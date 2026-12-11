import {
  PREDICTIVE_SEARCH_MAX_LIMIT,
  PredictiveSearchProduct,
  ShopifyAddItemInput,
  ShopifyCartClient,
  ShopifyCartError,
  ShopifyCartState,
  ShopifyMoneyConfig,
  buildStoreSearchPageUrl,
  fetchPredictiveSearchProducts,
  findMatchingVariant,
  formatShopifyMoney,
  shopifyRoute,
} from '../lib/shopifyCart';

interface RuntimeConfig {
  root?: string;
  moneyFormat?: string;
  currency?: string;
  locale?: string;
  designMode?: boolean;
  showShippingBar?: boolean;
  freeShippingThresholdCents?: number;
  shippingBarPrefix?: string;
  shippingBarRemainingSuffix?: string;
  shippingBarUnlockedText?: string;
}

interface CatalogCollectionConfig {
  handle: string;
  title: string;
  productsCount: number;
}

interface CatalogVariantJson {
  id: number;
  title: string;
  price: string | number;
  available: boolean;
}

interface CatalogProductJson {
  id: number;
  title: string;
  handle: string;
  vendor: string;
  product_type: string;
  images?: Array<{ src: string }>;
  featured_image?: string | { url?: string };
  variants?: CatalogVariantJson[];
  url?: string;
  price?: number;
  price_min?: number;
  available?: boolean;
}

type CatalogSearchResult = PredictiveSearchProduct;

declare global {
  interface Window {
    GUSTO_SHOPIFY?: RuntimeConfig;
    GustoTheme?: {
      getCart: () => ShopifyCartState | null;
      refreshCart: () => Promise<ShopifyCartState>;
      addToCart: (items: ShopifyAddItemInput[]) => Promise<ShopifyCartState>;
      changeLine: (key: string, qty: number) => Promise<ShopifyCartState>;
      openCart: () => void;
      closeCart: () => void;
      openStoreModal: () => void;
      openCatalogModal: () => void;
      bumpBasket: () => void;
      formatMoney: (cents: number) => string;
      subscribeCart: (cb: (cart: ShopifyCartState) => void) => () => void;
    };
  }
}

function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parsePriceToCents(raw: string | number | undefined): number {
  if (typeof raw === 'number') {
    // Shopify /collections/.../products.json returns string "18.90", while predictive search may return cents or decimal string
    return Number.isInteger(raw) && raw > 250 ? raw : Math.round(raw * 100);
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(',', '.').replace(/[^\d.]/g, '');
    const num = Number.parseFloat(cleaned);
    if (Number.isFinite(num)) return Math.round(num * 100);
  }
  return 0;
}

class GustoStorefrontController {
  private config: RuntimeConfig;
  private moneyConfig: ShopifyMoneyConfig;
  private cartClient: ShopifyCartClient;
  private cartState: ShopifyCartState | null = null;
  private cartListeners = new Set<(cart: ShopifyCartState) => void>();
  private lastFocusEl: HTMLElement | null = null;
  private modalOpen: 'cart' | 'store' | 'catalog' | null = null;

  // Catalog state
  private catalogCollections: CatalogCollectionConfig[] = [];
  private activeCatalogHandle = '';
  private catalogPage = 1;
  private catalogHasMore = false;
  private catalogItems: CatalogProductJson[] = [];
  private catalogSearchQuery = '';
  private catalogSearchResults: CatalogSearchResult[] = [];
  private catalogLoading = false;
  private catalogError = '';
  private searchTimer = 0;

  constructor() {
    this.config = window.GUSTO_SHOPIFY || {};
    this.moneyConfig = {
      moneyFormat: this.config.moneyFormat,
      currency: this.config.currency || 'EUR',
      locale: this.config.locale || 'de-DE',
    };
    this.cartClient = new ShopifyCartClient({ root: this.config.root });
    if (this.config.designMode) {
      document.body.classList.add('shopify-design-mode');
    }
  }

  init() {
    this.loadCatalogConfig();
    this.bindGlobalEvents();
    this.bindProductForms();
    this.updateNavThumb();
    this.refreshCart().catch((err) => {
      console.warn('Initial cart sync warning:', err);
    });
  }

  private loadCatalogConfig() {
    const el = document.getElementById('gusto-catalog-data');
    if (!el) return;
    try {
      const parsed = JSON.parse(el.textContent || '{}');
      this.catalogCollections = Array.isArray(parsed.collections) ? parsed.collections : [];
      if (this.catalogCollections.length > 0) {
        this.activeCatalogHandle = this.catalogCollections[0].handle;
      }
    } catch {
      this.catalogCollections = [];
    }
  }

  formatMoney(cents: number): string {
    return formatShopifyMoney(cents, this.moneyConfig);
  }

  getCart(): ShopifyCartState | null {
    return this.cartState;
  }

  subscribeCart(cb: (cart: ShopifyCartState) => void): () => void {
    this.cartListeners.add(cb);
    if (this.cartState) cb(this.cartState);
    return () => this.cartListeners.delete(cb);
  }

  private notifyCart(cart: ShopifyCartState) {
    this.cartState = cart;
    this.renderCartCount(cart.item_count);
    this.renderCartDrawer(cart);
    this.renderMainCart(cart);
    this.cartListeners.forEach((cb) => cb(cart));
  }

  async refreshCart(): Promise<ShopifyCartState> {
    const cart = await this.cartClient.getCart();
    this.notifyCart(cart);
    return cart;
  }

  async addToCart(items: ShopifyAddItemInput[]): Promise<ShopifyCartState> {
    this.setCartError('');
    const cart = await this.cartClient.addItems(items);
    this.notifyCart(cart);
    return cart;
  }

  async changeLine(key: string, qty: number): Promise<ShopifyCartState> {
    this.setCartError('');
    try {
      const cart = await this.cartClient.changeLineQuantity(key, qty);
      this.notifyCart(cart);
      return cart;
    } catch (err) {
      const msg =
        err instanceof ShopifyCartError
          ? err.message
          : 'Menge konnte nicht aktualisiert werden.';
      this.setCartError(msg);
      throw err;
    }
  }

  bumpBasket() {
    document.querySelectorAll<HTMLElement>('.nav-basket').forEach((btn) => {
      btn.classList.remove('bump');
      void btn.offsetWidth;
      btn.classList.add('bump');
    });
  }

  private renderCartCount(count: number) {
    document.querySelectorAll<HTMLElement>('[data-gusto-cart-count]').forEach((badge) => {
      badge.textContent = String(count);
      badge.hidden = count <= 0;
    });
    document.querySelectorAll<HTMLElement>('[data-gusto-cart-count-text]').forEach((el) => {
      el.textContent = String(count);
    });
    document.querySelectorAll<HTMLElement>('.nav-basket').forEach((btn) => {
      btn.setAttribute('aria-label', `Warenkorb öffnen (${count} Artikel)`);
    });
  }

  private setCartError(message: string) {
    const box = document.getElementById('gusto-cart-error');
    const mainBox = document.getElementById('gusto-main-cart-error');
    [box, mainBox].forEach((el) => {
      if (!el) return;
      if (message) {
        el.textContent = message;
        el.hidden = false;
      } else {
        el.textContent = '';
        el.hidden = true;
      }
    });
  }

  openCart() {
    this.closeAllModals(false);
    this.lastFocusEl = document.activeElement as HTMLElement | null;
    const modal = document.getElementById('gusto-cart-drawer');
    if (!modal) return;
    modal.hidden = false;
    this.modalOpen = 'cart';
    document.body.classList.add('gusto-modal-open');
    window.dispatchEvent(new CustomEvent('gusto:modal-change', { detail: { open: true } }));
    const closeBtn = modal.querySelector<HTMLElement>('[data-gusto-close-cart]');
    closeBtn?.focus();
    this.refreshCart().catch(() => {});
  }

  closeCart(restoreFocus = true) {
    const modal = document.getElementById('gusto-cart-drawer');
    if (modal) modal.hidden = true;
    if (this.modalOpen === 'cart') {
      this.modalOpen = null;
      document.body.classList.remove('gusto-modal-open');
      window.dispatchEvent(new CustomEvent('gusto:modal-change', { detail: { open: false } }));
      if (restoreFocus) this.lastFocusEl?.focus?.();
    }
  }

  openStoreModal() {
    this.closeAllModals(false);
    this.lastFocusEl = document.activeElement as HTMLElement | null;
    const modal = document.getElementById('gusto-store-modal');
    if (!modal) return;
    modal.hidden = false;
    this.modalOpen = 'store';
    document.body.classList.add('gusto-modal-open');
    window.dispatchEvent(new CustomEvent('gusto:modal-change', { detail: { open: true } }));
    const closeBtn = modal.querySelector<HTMLElement>('[data-gusto-close-store]');
    closeBtn?.focus();
  }

  closeStoreModal(restoreFocus = true) {
    const modal = document.getElementById('gusto-store-modal');
    if (modal) modal.hidden = true;
    if (this.modalOpen === 'store') {
      this.modalOpen = null;
      document.body.classList.remove('gusto-modal-open');
      window.dispatchEvent(new CustomEvent('gusto:modal-change', { detail: { open: false } }));
      if (restoreFocus) this.lastFocusEl?.focus?.();
    }
  }

  openCatalogModal() {
    this.closeAllModals(false);
    this.lastFocusEl = document.activeElement as HTMLElement | null;
    const modal = document.getElementById('gusto-catalog-modal');
    if (!modal) return;
    modal.hidden = false;
    this.modalOpen = 'catalog';
    document.body.classList.add('gusto-modal-open');
    window.dispatchEvent(new CustomEvent('gusto:modal-change', { detail: { open: true } }));
    const closeBtn = modal.querySelector<HTMLElement>('[data-gusto-close-catalog]');
    closeBtn?.focus();

    if (
      this.activeCatalogHandle &&
      this.catalogItems.length === 0 &&
      !this.catalogLoading
    ) {
      this.loadCollectionPage(this.activeCatalogHandle, 1, false);
    }
  }

  closeCatalogModal(restoreFocus = true) {
    const modal = document.getElementById('gusto-catalog-modal');
    if (modal) modal.hidden = true;
    if (this.modalOpen === 'catalog') {
      this.modalOpen = null;
      document.body.classList.remove('gusto-modal-open');
      window.dispatchEvent(new CustomEvent('gusto:modal-change', { detail: { open: false } }));
      if (restoreFocus) this.lastFocusEl?.focus?.();
    }
  }

  private closeAllModals(restoreFocus = true) {
    this.closeCart(restoreFocus);
    this.closeStoreModal(restoreFocus);
    this.closeCatalogModal(restoreFocus);
  }

  private renderCartDrawer(cart: ShopifyCartState) {
    const body = document.getElementById('gusto-cart-body');
    const footer = document.getElementById('gusto-cart-footer');
    const shippingWrap = document.getElementById('gusto-cart-shipping');
    if (!body || !footer) return;

    // Shipping threshold indicator (purely informational, never added to Shopify total)
    if (shippingWrap) {
      const showBar = this.config.showShippingBar && cart.item_count > 0;
      shippingWrap.hidden = !showBar;
      if (showBar) {
        const threshold = Math.max(100, this.config.freeShippingThresholdCents || 10000);
        const remaining = Math.max(0, threshold - cart.total_price);
        const pct = Math.min(100, Math.round((cart.total_price / threshold) * 100));
        const msgEl = shippingWrap.querySelector<HTMLElement>('[data-shipping-msg]');
        const pctEl = shippingWrap.querySelector<HTMLElement>('[data-shipping-pct]');
        const barEl = shippingWrap.querySelector<HTMLElement>('[data-shipping-bar]');
        if (msgEl) {
          msgEl.innerHTML =
            remaining > 0
              ? `${escapeHtml(this.config.shippingBarPrefix || 'Noch')} <strong class="mono">${escapeHtml(
                  this.formatMoney(remaining)
                )}</strong> ${escapeHtml(
                  this.config.shippingBarRemainingSuffix || 'bis zum kostenlosen Versand'
                )}`
              : `<span class="font-semibold text-[#2c6e49]">${escapeHtml(
                  this.config.shippingBarUnlockedText || 'Kostenloser Versand aktiviert!'
                )}</span>`;
        }
        if (pctEl) pctEl.textContent = `${pct}%`;
        if (barEl) barEl.style.width = `${pct}%`;
      }
    }

    if (cart.items.length === 0) {
      body.innerHTML = `
        <div class="flex h-full flex-col items-center justify-center text-center py-12">
          <p class="disp text-xl text-black/75">Noch keine Artikel im Korb</p>
          <p class="mt-2 max-w-xs text-sm text-black/60">
            Wähle eine Röstung im Shop, stelle dein 3er-Pack zusammen oder entdecke das Sortiment.
          </p>
        </div>
      `;
      footer.hidden = true;
      return;
    }

    body.innerHTML = `<ul class="space-y-4">${cart.items
      .map((item) => {
        const imgUrl = item.featured_image?.url || item.image || '';
        const variantSubtitle =
          item.variant_title && item.variant_title !== 'Default Title'
            ? item.variant_title
            : '';
        const bundleProp = item.properties?.Auswahl || '';
        const lineDiscount = item.line_level_total_discount || 0;

        return `
        <li class="flex gap-4 rounded-2xl border border-black/10 bg-white/75 p-4" data-line-key="${escapeHtml(
          item.key
        )}">
          <a href="${escapeHtml(
            item.url
          )}" class="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#f1ede7] p-1.5">
            ${
              imgUrl
                ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(
                    item.product_title
                  )}" class="h-full w-full object-contain" loading="lazy">`
                : `<span class="mono text-[10px] text-black/45">KAFFEE</span>`
            }
          </a>
          <div class="flex min-w-0 flex-1 flex-col justify-between">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <a href="${escapeHtml(
                  item.url
                )}" class="text-sm font-bold leading-snug hover:underline">${escapeHtml(
          item.product_title
        )}</a>
                ${
                  variantSubtitle
                    ? `<p class="mono mt-0.5 text-xs text-black/60">${escapeHtml(
                        variantSubtitle
                      )}</p>`
                    : ''
                }
                ${
                  bundleProp
                    ? `<p class="mono mt-0.5 text-[11px] text-[#9c4c1b] truncate">${escapeHtml(
                        bundleProp
                      )}</p>`
                    : ''
                }
              </div>
              <button type="button" data-cart-remove="${escapeHtml(
                item.key
              )}" class="shrink-0 p-1 text-black/45 transition-colors hover:text-black" aria-label="${escapeHtml(
          item.product_title
        )} entfernen">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
              </button>
            </div>
            <div class="mt-3 flex items-center justify-between">
              <div class="inline-flex items-center gap-2 rounded-full border border-black/15 px-2 py-0.5">
                <button type="button" data-cart-qty-delta="-1" data-line-key="${escapeHtml(
                  item.key
                )}" data-current-qty="${
          item.quantity
        }" class="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/5" aria-label="Menge verringern">−</button>
                <span class="mono w-5 text-center text-xs font-medium tabular-nums">${
                  item.quantity
                }</span>
                <button type="button" data-cart-qty-delta="1" data-line-key="${escapeHtml(
                  item.key
                )}" data-current-qty="${
          item.quantity
        }" class="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/5" aria-label="Menge erhöhen">+</button>
              </div>
              <div class="text-right">
                ${
                  lineDiscount > 0
                    ? `<div class="mono text-[11px] text-black/45 line-through tabular-nums">${escapeHtml(
                        this.formatMoney(item.original_line_price)
                      )}</div>`
                    : ''
                }
                <span class="mono text-sm font-medium tabular-nums">${escapeHtml(
                  this.formatMoney(item.final_line_price)
                )}</span>
              </div>
            </div>
          </div>
        </li>`;
      })
      .join('')}</ul>`;

    footer.hidden = false;
    const discountRow = document.getElementById('gusto-cart-discount-row');
    const discountVal = document.getElementById('gusto-cart-discount-val');
    const subtotalEl = document.getElementById('gusto-cart-subtotal');
    const checkoutBtn = document.getElementById('gusto-cart-checkout') as HTMLAnchorElement | null;

    if (discountRow && discountVal) {
      const hasDiscount = (cart.total_discount || 0) > 0;
      discountRow.hidden = !hasDiscount;
      if (hasDiscount) {
        discountVal.textContent = `−${this.formatMoney(cart.total_discount)}`;
      }
    }
    if (subtotalEl) {
      subtotalEl.textContent = this.formatMoney(cart.total_price);
    }
    if (checkoutBtn) {
      checkoutBtn.href = this.cartClient.getCheckoutUrl();
      checkoutBtn.textContent = `Zur Kasse · ${this.formatMoney(cart.total_price)}`;
    }
  }

  private renderMainCart(cart: ShopifyCartState) {
    const root = document.querySelector<HTMLElement>('[data-gusto-main-cart]');
    if (!root) return;

    const listEl = root.querySelector<HTMLElement>('[data-main-cart-items]');
    const summaryEl = root.querySelector<HTMLElement>('[data-main-cart-summary]');
    const emptyEl = root.querySelector<HTMLElement>('[data-main-cart-empty]');
    if (!listEl || !summaryEl || !emptyEl) return;

    if (cart.items.length === 0) {
      listEl.innerHTML = '';
      summaryEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    summaryEl.hidden = false;
    listEl.innerHTML = cart.items
      .map((item) => {
        const imgUrl = item.featured_image?.url || item.image || '';
        return `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-black/10 bg-white/80 p-4">
          <div class="flex items-center gap-4 min-w-0">
            <a href="${escapeHtml(item.url)}" class="flex h-20 w-16 shrink-0 items-center justify-center rounded-xl bg-[#f1ede7] p-1.5">
              ${
                imgUrl
                  ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.product_title)}" class="h-full w-full object-contain">`
                  : `<span class="mono text-[10px] text-black/45">KAFFEE</span>`
              }
            </a>
            <div class="min-w-0">
              <a href="${escapeHtml(item.url)}" class="font-bold text-sm hover:underline">${escapeHtml(
          item.product_title
        )}</a>
              ${
                item.variant_title && item.variant_title !== 'Default Title'
                  ? `<p class="mono text-xs text-black/60">${escapeHtml(item.variant_title)}</p>`
                  : ''
              }
              <p class="mono text-xs text-black/65 mt-1">${escapeHtml(
                this.formatMoney(item.final_price)
              )}</p>
            </div>
          </div>
          <div class="flex items-center justify-between sm:justify-end gap-4">
            <div class="inline-flex items-center gap-2 rounded-full border border-black/15 px-2.5 py-1">
              <button type="button" data-cart-qty-delta="-1" data-line-key="${escapeHtml(
                item.key
              )}" data-current-qty="${item.quantity}" class="h-6 w-6 rounded-full hover:bg-black/5">−</button>
              <span class="mono w-6 text-center text-xs font-medium tabular-nums">${
                item.quantity
              }</span>
              <button type="button" data-cart-qty-delta="1" data-line-key="${escapeHtml(
                item.key
              )}" data-current-qty="${item.quantity}" class="h-6 w-6 rounded-full hover:bg-black/5">+</button>
            </div>
            <span class="mono text-sm font-bold tabular-nums min-w-[76px] text-right">${escapeHtml(
              this.formatMoney(item.final_line_price)
            )}</span>
            <button type="button" data-cart-remove="${escapeHtml(
              item.key
            )}" class="p-1.5 text-black/50 hover:text-black" aria-label="Entfernen">✕</button>
          </div>
        </div>`;
      })
      .join('');

    const totalEl = summaryEl.querySelector<HTMLElement>('[data-main-cart-total]');
    const discountEl = summaryEl.querySelector<HTMLElement>('[data-main-cart-discount]');
    if (totalEl) totalEl.textContent = this.formatMoney(cart.total_price);
    if (discountEl) {
      discountEl.hidden = (cart.total_discount || 0) <= 0;
      discountEl.textContent = `−${this.formatMoney(cart.total_discount || 0)}`;
    }
  }

  private async loadCollectionPage(handle: string, page: number, append: boolean) {
    this.catalogLoading = true;
    this.catalogError = '';
    this.activeCatalogHandle = handle;
    this.catalogPage = page;
    this.renderCatalogBody();

    try {
      const limit = 24;
      const primaryUrl = shopifyRoute(
        `collections/${encodeURIComponent(handle)}/products.json?limit=${limit}&page=${page}`,
        this.config.root
      );
      let resp = await fetch(primaryUrl, { headers: { Accept: 'application/json' } });

      // Some stores do not have an explicit "all" collection handle; /products.json lists the whole catalog
      if (!resp.ok && handle === 'all') {
        const fallbackUrl = shopifyRoute(
          `products.json?limit=${limit}&page=${page}`,
          this.config.root
        );
        resp = await fetch(fallbackUrl, { headers: { Accept: 'application/json' } });
      }

      if (!resp.ok) throw new Error(`Status ${resp.status}`);
      const data = (await resp.json()) as { products?: CatalogProductJson[] };
      const list = Array.isArray(data.products) ? data.products : [];

      if (append) {
        const seen = new Set(this.catalogItems.map((p) => p.id));
        const fresh = list.filter((p) => !seen.has(p.id));
        this.catalogItems = [...this.catalogItems, ...fresh];
      } else {
        this.catalogItems = list;
      }

      const col = this.catalogCollections.find((c) => c.handle === handle);
      const total = col?.productsCount || 0;
      this.catalogHasMore =
        list.length === limit && (total === 0 || this.catalogItems.length < total);
    } catch {
      this.catalogError = 'Produkte konnten nicht geladen werden. Bitte erneut versuchen.';
    } finally {
      this.catalogLoading = false;
      this.renderCatalogBody();
    }
  }

  private async runStoreSearch(query: string) {
    this.catalogSearchQuery = query;
    const trimmed = query.trim();
    if (!trimmed) {
      this.catalogSearchResults = [];
      this.catalogError = '';
      this.renderCatalogBody();
      return;
    }

    this.catalogLoading = true;
    this.catalogError = '';
    this.renderCatalogBody();

    try {
      this.catalogSearchResults = await fetchPredictiveSearchProducts(trimmed, {
        limit: PREDICTIVE_SEARCH_MAX_LIMIT,
        root: this.config.root,
      });
    } catch (err) {
      this.catalogSearchResults = [];
      this.catalogError =
        err instanceof ShopifyCartError
          ? err.message
          : 'Suche im Shop fehlgeschlagen. Bitte später erneut versuchen.';
    } finally {
      this.catalogLoading = false;
      this.renderCatalogBody();
    }
  }

  private renderCatalogBody() {
    const modal = document.getElementById('gusto-catalog-modal');
    if (!modal) return;

    const statusEl = modal.querySelector<HTMLElement>('[data-catalog-status]');
    const gridEl = modal.querySelector<HTMLElement>('[data-catalog-grid]');
    const loadMoreBtn = modal.querySelector<HTMLButtonElement>('[data-catalog-load-more]');
    const errEl = modal.querySelector<HTMLElement>('[data-catalog-error]');
    if (!gridEl) return;

    modal.querySelectorAll<HTMLButtonElement>('[data-catalog-tab]').forEach((btn) => {
      const active =
        !this.catalogSearchQuery.trim() && btn.dataset.catalogTab === this.activeCatalogHandle;
      btn.setAttribute('aria-selected', String(active));
      btn.className = active
        ? 'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors bg-[#1d1a22] text-[#f8f2ea]'
        : 'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors border border-black/10 bg-white/80 text-[#1d1a22] hover:bg-white';
    });

    if (errEl) {
      errEl.hidden = !this.catalogError;
      errEl.textContent = this.catalogError;
    }

    const trimmedSearch = this.catalogSearchQuery.trim();
    const isSearching = trimmedSearch.length > 0;
    const fullSearchHref = isSearching
      ? buildStoreSearchPageUrl(trimmedSearch, this.config.root)
      : '';

    if (statusEl) {
      if (isSearching) {
        statusEl.innerHTML = this.catalogLoading
          ? 'Suche Vorschläge im Shop...'
          : `${this.catalogSearchResults.length} Vorschläge (max. ${PREDICTIVE_SEARCH_MAX_LIMIT}) für „${escapeHtml(
              trimmedSearch
            )}“ · <a href="${escapeHtml(
              fullSearchHref
            )}" class="font-semibold text-[#1d1a22] underline underline-offset-4">Alle Suchergebnisse anzeigen &rarr;</a>`;
      } else {
        const col = this.catalogCollections.find((c) => c.handle === this.activeCatalogHandle);
        const total = col?.productsCount || this.catalogItems.length;
        statusEl.textContent =
          total > this.catalogItems.length
            ? `Zeige ${this.catalogItems.length} von ${total} Produkten (${col?.title || ''})`
            : `${this.catalogItems.length} Produkte (${col?.title || 'Kategorie'})`;
      }
    }

    if (loadMoreBtn) {
      const showLoadMore = !isSearching && (this.catalogHasMore || (this.catalogLoading && this.catalogItems.length > 0));
      loadMoreBtn.hidden = !showLoadMore;
      loadMoreBtn.disabled = this.catalogLoading;
      loadMoreBtn.textContent = this.catalogLoading
        ? 'Lade weitere Produkte...'
        : 'Mehr Produkte laden';
    }

    if (this.catalogLoading && (!isSearching ? this.catalogItems.length === 0 : true)) {
      gridEl.innerHTML = `<div class="col-span-full py-12 text-center text-sm text-black/60">Lade Produkte aus dem Shop...</div>`;
      return;
    }

    if (isSearching) {
      if (this.catalogError) {
        gridEl.innerHTML = `<div class="col-span-full py-10 text-center"><a href="${escapeHtml(
          fullSearchHref
        )}" class="inline-flex rounded-full bg-[#1d1a22] px-5 py-2.5 text-xs font-bold text-[#f8f2ea]">Direkt zur Shop-Suche &rarr;</a></div>`;
        return;
      }
      if (this.catalogSearchResults.length === 0) {
        gridEl.innerHTML = `<div class="col-span-full py-12 text-center"><p class="disp text-xl text-black/75">Keine direkten Vorschläge</p><p class="mt-1.5 text-sm text-black/60">Prüfe die vollständige Suche oder passe den Suchbegriff an.</p><a href="${escapeHtml(
          fullSearchHref
        )}" class="mt-4 inline-flex rounded-full bg-[#1d1a22] px-5 py-2.5 text-xs font-bold text-[#f8f2ea]">Alle Ergebnisse auf der Suchseite prüfen &rarr;</a></div>`;
        return;
      }
      gridEl.innerHTML =
        this.catalogSearchResults
          .map((p) => {
            const img = p.featured_image?.url || p.image || '';
            const cents = parsePriceToCents(p.price_min ?? p.price);
            const href = p.url || shopifyRoute(`products/${p.handle}`, this.config.root);
            return `
            <article class="flex flex-col justify-between rounded-2xl border border-black/10 bg-white/80 p-4">
              <div>
                <a href="${escapeHtml(href)}" class="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-xl bg-[#f1ede7] p-3">
                  ${
                    img
                      ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(p.title)}" loading="lazy" class="h-full w-full object-contain">`
                      : `<span class="mono text-xs text-black/40">KAFFEE</span>`
                  }
                </a>
                <div class="mt-3 flex items-center justify-between gap-2">
                  <span class="mono text-[11px] uppercase tracking-wider text-black/55">${escapeHtml(
                    p.vendor || 'Gusto Caffè'
                  )}</span>
                  ${
                    p.type
                      ? `<span class="rounded-md bg-[#f4d793]/70 px-2 py-0.5 text-[11px] font-semibold text-[#1d1a22]">${escapeHtml(
                          p.type
                        )}</span>`
                      : ''
                  }
                </div>
                <a href="${escapeHtml(href)}" class="mt-1.5 block line-clamp-2 text-sm font-bold leading-snug hover:underline">${escapeHtml(
              p.title
            )}</a>
              </div>
              <div class="mt-4 border-t border-black/8 pt-3 flex items-center justify-between gap-2">
                <span class="mono text-base font-medium tabular-nums">${escapeHtml(
                  this.formatMoney(cents)
                )}</span>
                <a href="${escapeHtml(
                  href
                )}" class="rounded-full bg-[#1d1a22] px-4 py-2 text-xs font-bold text-[#f8f2ea]">Produkt &amp; Optionen</a>
              </div>
            </article>`;
          })
          .join('') +
        `<div class="col-span-full mt-2 flex justify-center border-t border-black/10 pt-5">
          <a href="${escapeHtml(
            fullSearchHref
          )}" class="inline-flex items-center gap-2 rounded-full border border-black/20 bg-white px-6 py-2.5 text-xs font-bold text-[#1d1a22] hover:bg-black/5">
            Alle Suchergebnisse für „${escapeHtml(trimmedSearch)}“ öffnen &rarr;
          </a>
        </div>`;
      return;
    }

    if (this.catalogItems.length === 0) {
      gridEl.innerHTML = `<div class="col-span-full py-12 text-center text-sm text-black/60">Keine Produkte in dieser Kategorie konfiguriert.</div>`;
      return;
    }

    gridEl.innerHTML = this.catalogItems
      .map((product) => {
        const variants = product.variants || [];
        const hasMultiple = variants.length > 1;
        const firstAvail = variants.find((v) => v.available) || variants[0];
        const img =
          product.images?.[0]?.src ||
          (typeof product.featured_image === 'string'
            ? product.featured_image
            : product.featured_image?.url) ||
          '';
        const href = shopifyRoute(`products/${product.handle}`, this.config.root);
        const initialCents = parsePriceToCents(firstAvail?.price ?? product.price);
        const anyAvail = variants.some((v) => v.available);

        return `
        <article class="flex flex-col justify-between rounded-2xl border border-black/10 bg-white/80 p-4" data-catalog-product>
          <div>
            <a href="${escapeHtml(
              href
            )}" class="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-xl bg-[#f1ede7] p-3">
              ${
                img
                  ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(
                      product.title
                    )}" loading="lazy" class="h-full w-full object-contain">`
                  : `<span class="mono text-xs text-black/40">KAFFEE</span>`
              }
            </a>
            <div class="mt-3 flex items-center justify-between gap-2">
              <span class="mono text-[11px] uppercase tracking-wider text-black/55">${escapeHtml(
                product.vendor || 'Gusto Caffè'
              )}</span>
              ${
                product.product_type
                  ? `<span class="rounded-md bg-[#f4d793]/70 px-2 py-0.5 text-[11px] font-semibold text-[#1d1a22]">${escapeHtml(
                      product.product_type
                    )}</span>`
                  : ''
              }
            </div>
            <a href="${escapeHtml(
              href
            )}" class="mt-1.5 block line-clamp-2 text-sm font-bold leading-snug hover:underline">${escapeHtml(
          product.title
        )}</a>
          </div>
          <div class="mt-4 border-t border-black/8 pt-3">
            <div class="flex items-center justify-between gap-2">
              <span class="mono text-base font-medium tabular-nums" data-card-price>${escapeHtml(
                this.formatMoney(initialCents)
              )}</span>
              <a href="${escapeHtml(
                href
              )}" class="text-xs font-medium text-black/65 underline underline-offset-4 hover:text-black">Details</a>
            </div>
            ${
              hasMultiple
                ? `<select data-catalog-variant-select class="mt-2.5 w-full rounded-full border border-black/15 bg-white px-3 py-1.5 text-xs text-[#1d1a22]">
                    ${variants
                      .map(
                        (v) =>
                          `<option value="${v.id}" data-price-cents="${parsePriceToCents(
                            v.price
                          )}" ${v.available ? '' : 'disabled'} ${
                            firstAvail?.id === v.id ? 'selected' : ''
                          }>${escapeHtml(v.title)} · ${escapeHtml(
                            this.formatMoney(parsePriceToCents(v.price))
                          )}${v.available ? '' : ' (Ausverkauft)'}</option>`
                      )
                      .join('')}
                   </select>`
                : ''
            }
            <button type="button" data-catalog-add data-variant-id="${
              firstAvail?.id || ''
            }" ${
          !anyAvail || !firstAvail ? 'disabled' : ''
        } class="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#1d1a22] py-2.5 text-xs font-bold text-[#f8f2ea] transition-colors hover:bg-[#2f2a37] disabled:opacity-45">
              ${anyAvail ? 'In den Warenkorb' : 'Ausverkauft'}
            </button>
          </div>
        </article>`;
      })
      .join('');
  }

  private bindProductForms() {
    document
      .querySelectorAll<HTMLFormElement>('[data-gusto-product-form]')
      .forEach((form) => {
        if (form.dataset.gustoBound === '1') return;
        form.dataset.gustoBound = '1';

        const variantsJsonEl = form.querySelector<HTMLScriptElement>(
          'script[data-product-variants]'
        );
        if (!variantsJsonEl) return;

        let variants: Array<{
          id: number;
          title: string;
          price: number;
          compare_at_price: number | null;
          available: boolean;
          featured_image?: { src?: string } | null;
          options: string[];
        }> = [];
        try {
          variants = JSON.parse(variantsJsonEl.textContent || '[]');
        } catch {
          return;
        }

        const variantInput = form.querySelector<HTMLInputElement>('input[name="id"]');
        const qtyInput = form.querySelector<HTMLInputElement>('input[name="quantity"]');
        const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
        const priceEl = form.querySelector<HTMLElement>('[data-product-price]');
        const compareEl = form.querySelector<HTMLElement>('[data-product-compare-price]');
        const errorEl = form.querySelector<HTMLElement>('[data-product-error]');
        const mainImg = document.querySelector<HTMLImageElement>('[data-product-main-image]');

        const syncVariant = () => {
          const selects = Array.from(
            form.querySelectorAll<HTMLSelectElement>('[data-product-option-select]')
          );
          const chosenOptions = selects.map((s) => s.value);
          const match = findMatchingVariant(variants, chosenOptions);

          if (!match) {
            if (variantInput) variantInput.value = '';
            if (priceEl) priceEl.textContent = '—';
            if (compareEl) compareEl.hidden = true;
            if (submitBtn) {
              submitBtn.disabled = true;
              submitBtn.textContent =
                submitBtn.dataset.unavailableLabel || 'Nicht verfügbar';
            }
            if (errorEl) {
              errorEl.textContent =
                'Diese Kombination ist leider nicht verfügbar. Bitte wähle eine andere Variante.';
              errorEl.hidden = false;
            }
            return;
          }

          if (errorEl) {
            errorEl.textContent = '';
            errorEl.hidden = true;
          }
          if (variantInput) variantInput.value = String(match.id);
          if (priceEl) priceEl.textContent = this.formatMoney(match.price);
          if (compareEl) {
            if (match.compare_at_price && match.compare_at_price > match.price) {
              compareEl.textContent = this.formatMoney(match.compare_at_price);
              compareEl.hidden = false;
            } else {
              compareEl.hidden = true;
            }
          }
          if (submitBtn) {
            submitBtn.disabled = !match.available;
            submitBtn.textContent = match.available
              ? submitBtn.dataset.addLabel || 'In den Warenkorb'
              : submitBtn.dataset.soldOutLabel || 'Ausverkauft';
          }
          if (mainImg && match.featured_image?.src) {
            mainImg.src = match.featured_image.src;
          }
        };

        form.addEventListener('change', (e) => {
          if ((e.target as HTMLElement).matches('[data-product-option-select]')) {
            syncVariant();
          }
        });

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (!variantInput || !submitBtn || submitBtn.disabled) return;
          const variantId = Number(variantInput.value);
          if (!Number.isInteger(variantId) || variantId <= 0) {
            if (errorEl) {
              errorEl.textContent =
                'Bitte wähle zuerst eine verfügbare Produktvariante.';
              errorEl.hidden = false;
            }
            return;
          }

          const qty = Math.max(1, Number(qtyInput?.value || 1));
          if (errorEl) errorEl.hidden = true;

          const prevText = submitBtn.textContent;
          submitBtn.disabled = true;
          submitBtn.textContent = 'Wird hinzugefügt...';
          try {
            await this.addToCart([{ id: variantId, quantity: qty }]);
            this.bumpBasket();
            this.openCart();
          } catch (err) {
            if (errorEl) {
              errorEl.textContent =
                err instanceof ShopifyCartError
                  ? err.message
                  : 'Artikel konnte nicht hinzugefügt werden.';
              errorEl.hidden = false;
            }
          } finally {
            syncVariant();
            if (!submitBtn.disabled && submitBtn.textContent === 'Wird hinzugefügt...') {
              submitBtn.textContent = prevText;
            }
          }
        });

        syncVariant();
      });
  }

  private updateNavThumb() {
    const nav = document.querySelector<HTMLElement>('.site-nav');
    if (!nav) return;
    const activeBtn = nav.querySelector<HTMLElement>('.nav-pill-btn.active');
    const thumb = nav.querySelector<HTMLElement>('.nav-pill-thumb');
    if (activeBtn && thumb) {
      thumb.style.left = `${activeBtn.offsetLeft}px`;
      thumb.style.width = `${activeBtn.offsetWidth}px`;
    }
  }

  private bindGlobalEvents() {
    document.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement;

      const openCartTrigger = target.closest('[data-gusto-open-cart]');
      if (openCartTrigger) {
        e.preventDefault();
        this.openCart();
        return;
      }
      if (target.closest('[data-gusto-close-cart]') || target.id === 'gusto-cart-drawer') {
        this.closeCart();
        return;
      }

      if (target.closest('[data-gusto-open-store]')) {
        e.preventDefault();
        this.openStoreModal();
        return;
      }
      if (target.closest('[data-gusto-close-store]') || target.id === 'gusto-store-modal') {
        this.closeStoreModal();
        return;
      }

      if (target.closest('[data-gusto-open-catalog]')) {
        e.preventDefault();
        this.openCatalogModal();
        return;
      }
      if (target.closest('[data-gusto-close-catalog]') || target.id === 'gusto-catalog-modal') {
        this.closeCatalogModal();
        return;
      }

      const scrollNav = target.closest<HTMLElement>('[data-nav-target]');
      if (scrollNav) {
        const secId = scrollNav.dataset.navTarget || '';
        const secEl = secId ? document.getElementById(secId) : null;
        if (secEl) {
          e.preventDefault();
          const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          secEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
          return;
        }
      }

      const jumpRange = target.closest('[data-gusto-jump-range]');
      if (jumpRange) {
        this.closeStoreModal(false);
        const rangeEl = document.getElementById('range');
        if (rangeEl) {
          e.preventDefault();
          const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          rangeEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
        }
        return;
      }

      const qtyBtn = target.closest<HTMLButtonElement>('[data-cart-qty-delta]');
      if (qtyBtn && !qtyBtn.disabled) {
        const key = qtyBtn.dataset.lineKey || '';
        const curr = Number(qtyBtn.dataset.currentQty || 0);
        const delta = Number(qtyBtn.dataset.cartQtyDelta || 0);
        qtyBtn.disabled = true;
        try {
          await this.changeLine(key, Math.max(0, curr + delta));
        } finally {
          qtyBtn.disabled = false;
        }
        return;
      }

      const remBtn = target.closest<HTMLButtonElement>('[data-cart-remove]');
      if (remBtn && !remBtn.disabled) {
        const key = remBtn.dataset.cartRemove || '';
        remBtn.disabled = true;
        try {
          await this.changeLine(key, 0);
        } finally {
          remBtn.disabled = false;
        }
        return;
      }

      const catTab = target.closest<HTMLButtonElement>('[data-catalog-tab]');
      if (catTab) {
        const handle = catTab.dataset.catalogTab || '';
        this.catalogSearchQuery = '';
        const input = document.querySelector<HTMLInputElement>('[data-catalog-search]');
        if (input) input.value = '';
        if (handle) this.loadCollectionPage(handle, 1, false);
        return;
      }

      if (target.closest('[data-catalog-load-more]')) {
        if (this.activeCatalogHandle && !this.catalogLoading) {
          this.loadCollectionPage(this.activeCatalogHandle, this.catalogPage + 1, true);
        }
        return;
      }

      const catAdd = target.closest<HTMLButtonElement>('[data-catalog-add]');
      if (catAdd && !catAdd.disabled) {
        const card = catAdd.closest('[data-catalog-product]');
        const select = card?.querySelector<HTMLSelectElement>('[data-catalog-variant-select]');
        const variantId = Number(select?.value || catAdd.dataset.variantId || 0);
        if (!variantId) return;

        catAdd.disabled = true;
        const origText = catAdd.textContent;
        catAdd.textContent = 'Wird hinzugefügt...';
        try {
          await this.addToCart([{ id: variantId, quantity: 1 }]);
          this.bumpBasket();
          catAdd.textContent = 'Hinzugefügt ✓';
          catAdd.classList.add('bg-[#2c6e49]');
          window.setTimeout(() => {
            catAdd.textContent = origText;
            catAdd.classList.remove('bg-[#2c6e49]');
            catAdd.disabled = false;
          }, 1100);
        } catch (err) {
          catAdd.textContent =
            err instanceof ShopifyCartError ? 'Nicht verfügbar' : 'Fehler';
          const errEl = document.querySelector<HTMLElement>('[data-catalog-error]');
          if (errEl) {
            errEl.textContent =
              err instanceof ShopifyCartError
                ? err.message
                : 'Artikel konnte nicht hinzugefügt werden.';
            errEl.hidden = false;
          }
          window.setTimeout(() => {
            catAdd.textContent = origText;
            catAdd.disabled = false;
          }, 1600);
        }
        return;
      }

      const quickAdd = target.closest<HTMLButtonElement>('[data-gusto-quick-add]');
      if (quickAdd && !quickAdd.disabled) {
        const variantId = Number(quickAdd.dataset.variantId || 0);
        if (!variantId) return;
        quickAdd.disabled = true;
        const orig = quickAdd.textContent;
        quickAdd.textContent = 'Wird hinzugefügt...';
        try {
          await this.addToCart([{ id: variantId, quantity: 1 }]);
          this.bumpBasket();
          this.openCart();
        } finally {
          quickAdd.disabled = false;
          quickAdd.textContent = orig;
        }
      }
    });

    document.addEventListener('change', (e) => {
      const select = (e.target as HTMLElement).closest<HTMLSelectElement>(
        '[data-catalog-variant-select]'
      );
      if (select) {
        const card = select.closest('[data-catalog-product]');
        const priceEl = card?.querySelector<HTMLElement>('[data-card-price]');
        const addBtn = card?.querySelector<HTMLButtonElement>('[data-catalog-add]');
        const opt = select.selectedOptions[0];
        if (priceEl && opt?.dataset.priceCents) {
          priceEl.textContent = this.formatMoney(Number(opt.dataset.priceCents));
        }
        if (addBtn) {
          addBtn.dataset.variantId = select.value;
          addBtn.disabled = Boolean(opt?.disabled);
        }
      }
    });

    document.addEventListener('input', (e) => {
      const searchInput = (e.target as HTMLElement).closest<HTMLInputElement>(
        '[data-catalog-search]'
      );
      if (!searchInput) return;
      window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => {
        this.runStoreSearch(searchInput.value);
      }, 260);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modalOpen) {
        this.closeAllModals(true);
      }
    });

    window.addEventListener('resize', () => this.updateNavThumb());
    document.addEventListener('shopify:section:load', () => {
      this.updateNavThumb();
      this.bindProductForms();
    });
  }
}

const controller = new GustoStorefrontController();

window.GustoTheme = {
  getCart: () => controller.getCart(),
  refreshCart: () => controller.refreshCart(),
  addToCart: (items) => controller.addToCart(items),
  changeLine: (key, qty) => controller.changeLine(key, qty),
  openCart: () => controller.openCart(),
  closeCart: () => controller.closeCart(),
  openStoreModal: () => controller.openStoreModal(),
  openCatalogModal: () => controller.openCatalogModal(),
  bumpBasket: () => controller.bumpBasket(),
  formatMoney: (cents) => controller.formatMoney(cents),
  subscribeCart: (cb) => controller.subscribeCart(cb),
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => controller.init());
} else {
  controller.init();
}
