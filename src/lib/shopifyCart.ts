export interface ShopifyCartDiscountAllocation {
  amount: number;
  discount_application?: {
    title?: string;
    type?: string;
  };
}

export interface ShopifyCartLineItem {
  id: number;
  key: string;
  product_id: number;
  variant_id: number;
  title: string;
  product_title: string;
  variant_title: string | null;
  quantity: number;
  price: number;
  original_price: number;
  final_price: number;
  line_price: number;
  original_line_price: number;
  final_line_price: number;
  line_level_total_discount: number;
  line_level_discount_allocations?: ShopifyCartDiscountAllocation[];
  url: string;
  image: string | null;
  featured_image?: {
    url?: string;
    alt?: string;
  } | null;
  properties: Record<string, string> | null;
  handle: string;
}

export interface ShopifyCartState {
  token: string;
  currency: string;
  item_count: number;
  original_total_price: number;
  total_discount: number;
  total_price: number;
  items_subtotal_price?: number;
  cart_level_discount_applications?: Array<{
    title: string;
    total_allocated_amount: number;
  }>;
  items: ShopifyCartLineItem[];
}

export interface ShopifyAddItemInput {
  id: number;
  quantity: number;
  properties?: Record<string, string>;
}

export interface ShopifyMoneyConfig {
  moneyFormat?: string;
  currency?: string;
  locale?: string;
}

export class ShopifyCartError extends Error {
  status: number;
  description?: string;

  constructor(message: string, status = 0, description?: string) {
    super(description || message);
    this.name = 'ShopifyCartError';
    this.status = status;
    this.description = description;
  }
}

export function getShopifyRoot(rootOverride?: string): string {
  if (rootOverride && typeof rootOverride === 'string') {
    return rootOverride.endsWith('/') ? rootOverride : `${rootOverride}/`;
  }
  const win = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
  const shopify = win?.Shopify as { routes?: { root?: string } } | undefined;
  const raw = shopify?.routes?.root;
  if (!raw || typeof raw !== 'string') return '/';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export function shopifyRoute(path: string, rootOverride?: string): string {
  const root = getShopifyRoot(rootOverride);
  const clean = path.replace(/^\/+/, '');
  return `${root}${clean}`;
}

function formatNumberWithDelimiters(
  numberCents: number,
  precision = 2,
  thousands = ',',
  decimal = '.'
): string {
  if (Number.isNaN(numberCents) || numberCents === null || numberCents === undefined) {
    return '0';
  }
  const fixed = (numberCents / 100).toFixed(precision);
  const parts = fixed.split('.');
  const dollars = parts[0].replace(/(\d)(?=(\d\d\d)+(?!\d))/g, `$1${thousands}`);
  const cents = parts[1] ? `${decimal}${parts[1]}` : '';
  return `${dollars}${cents}`;
}

export function formatShopifyMoney(
  cents: number,
  config: ShopifyMoneyConfig = {}
): string {
  const value = Number.isFinite(cents) ? cents : 0;
  const rawFormat = config.moneyFormat || '';
  const moneyFormat = rawFormat.replace(/<[^>]*>/g, '').trim();

  if (moneyFormat && /\{\{\s*amount/.test(moneyFormat)) {
    const placeholderRegex = /\{\{\s*(\w+)\s*\}\}/;
    const match = moneyFormat.match(placeholderRegex);
    if (match) {
      let formatted = '';
      switch (match[1]) {
        case 'amount':
          formatted = formatNumberWithDelimiters(value, 2, ',', '.');
          break;
        case 'amount_no_decimals':
          formatted = formatNumberWithDelimiters(value, 0, ',', '.');
          break;
        case 'amount_with_comma_separator':
          formatted = formatNumberWithDelimiters(value, 2, '.', ',');
          break;
        case 'amount_no_decimals_with_comma_separator':
          formatted = formatNumberWithDelimiters(value, 0, '.', ',');
          break;
        case 'amount_with_apostrophe_separator':
          formatted = formatNumberWithDelimiters(value, 2, "'", '.');
          break;
        case 'amount_with_space_separator':
          formatted = formatNumberWithDelimiters(value, 2, ' ', ',');
          break;
        default:
          formatted = formatNumberWithDelimiters(value, 2, '.', ',');
      }
      return moneyFormat.replace(placeholderRegex, formatted);
    }
  }

  const currency = config.currency || 'EUR';
  const locale = config.locale || 'de-DE';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
    }).format(value / 100);
  } catch {
    return `${(value / 100).toFixed(2)} ${currency}`;
  }
}

export interface BundleSlotSelection {
  variantId: number;
  title: string;
  priceCents: number;
  available: boolean;
}

/**
 * Aggregates 3-pack picks into real Shopify variant quantities so Shopify validates
 * stock accurately per SKU/variant and applies native Shopify automatic discounts.
 */
export function aggregateBundleItems(
  selections: BundleSlotSelection[],
  bundleLabel = '3er-Pack'
): ShopifyAddItemInput[] {
  const summaryNames = selections.map((s) => s.title).join(' · ');
  const grouped = new Map<number, ShopifyAddItemInput>();

  for (const sel of selections) {
    if (!Number.isInteger(sel.variantId) || sel.variantId <= 0) {
      throw new ShopifyCartError(
        `Ungültige Produktvariante für "${sel.title}". Bitte Variante im Shopify-Admin prüfen.`,
        400
      );
    }
    if (!sel.available) {
      throw new ShopifyCartError(
        `"${sel.title}" ist aktuell nicht verfügbar.`,
        422
      );
    }
    const existing = grouped.get(sel.variantId);
    if (existing) {
      existing.quantity += 1;
    } else {
      grouped.set(sel.variantId, {
        id: sel.variantId,
        quantity: 1,
        properties: {
          _gusto_bundle: bundleLabel,
          Auswahl: summaryNames,
        },
      });
    }
  }

  return Array.from(grouped.values());
}

export const PREDICTIVE_SEARCH_MAX_LIMIT = 10;

export interface PredictiveSearchProduct {
  id: number;
  title: string;
  handle: string;
  vendor?: string;
  type?: string;
  url: string;
  image?: string;
  featured_image?: { url?: string };
  price?: string | number;
  price_min?: string | number;
  available?: boolean;
}

export function buildPredictiveSearchUrl(
  query: string,
  limit = PREDICTIVE_SEARCH_MAX_LIMIT,
  rootOverride?: string
): string {
  const safeLimit = Math.max(1, Math.min(PREDICTIVE_SEARCH_MAX_LIMIT, Math.floor(limit)));
  return shopifyRoute(
    `search/suggest.json?q=${encodeURIComponent(query.trim())}&resources[type]=product&resources[limit]=${safeLimit}&resources[options][unavailable_products]=show`,
    rootOverride
  );
}

export function buildStoreSearchPageUrl(query: string, rootOverride?: string): string {
  return shopifyRoute(`search?q=${encodeURIComponent(query.trim())}&type=product`, rootOverride);
}

export async function fetchPredictiveSearchProducts(
  query: string,
  options: { limit?: number; root?: string; fetchImpl?: typeof fetch } = {}
): Promise<PredictiveSearchProduct[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const fetchFn = options.fetchImpl || globalThis.fetch.bind(globalThis);
  const url = buildPredictiveSearchUrl(trimmed, options.limit, options.root);

  let resp: Response;
  try {
    resp = await fetchFn(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new ShopifyCartError('Netzwerkfehler bei der Shop-Suche.', 0);
  }

  let data: unknown = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok) {
    throw extractShopifyError(
      data,
      `Suche im Shop fehlgeschlagen (${resp.status}).`,
      resp.status
    );
  }

  const parsed = data as {
    resources?: { results?: { products?: PredictiveSearchProduct[] } };
  } | null;
  return Array.isArray(parsed?.resources?.results?.products)
    ? parsed!.resources!.results!.products!
    : [];
}

export function findMatchingVariant<T extends { options: string[] }>(
  variants: T[],
  chosenOptions: string[]
): T | null {
  if (!Array.isArray(variants) || variants.length === 0) return null;
  if (chosenOptions.length === 0) {
    return variants.length === 1 ? variants[0] : null;
  }
  return (
    variants.find(
      (v) =>
        Array.isArray(v.options) &&
        v.options.length >= chosenOptions.length &&
        chosenOptions.every((opt, idx) => v.options[idx] === opt)
    ) || null
  );
}

export function extractShopifyError(payload: unknown, fallback: string, status = 0): ShopifyCartError {
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    const desc =
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim()
        : undefined;
    const msg =
      typeof obj.message === 'string' && obj.message.trim()
        ? obj.message.trim()
        : fallback;
    return new ShopifyCartError(msg, status, desc || msg);
  }
  return new ShopifyCartError(fallback, status, fallback);
}

export class ShopifyCartClient {
  private rootOverride?: string;
  private fetchImpl: typeof fetch;
  private busy = false;

  constructor(options: { root?: string; fetchImpl?: typeof fetch } = {}) {
    this.rootOverride = options.root;
    this.fetchImpl = options.fetchImpl || globalThis.fetch.bind(globalThis);
  }

  isBusy(): boolean {
    return this.busy;
  }

  private async requestJson<T>(url: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          ...(init?.headers || {}),
        },
        ...init,
      });
    } catch {
      throw new ShopifyCartError(
        'Netzwerkfehler beim Verbinden mit dem Warenkorb.',
        0
      );
    }

    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw extractShopifyError(
        data,
        `Warenkorb-Anfrage fehlgeschlagen (${response.status}).`,
        response.status
      );
    }

    return data as T;
  }

  async getCart(): Promise<ShopifyCartState> {
    return this.requestJson<ShopifyCartState>(
      shopifyRoute('cart.js', this.rootOverride),
      { method: 'GET', cache: 'no-store' }
    );
  }

  async addItems(items: ShopifyAddItemInput[]): Promise<ShopifyCartState> {
    if (this.busy) {
      throw new ShopifyCartError('Eine Warenkorb-Aktion läuft bereits.', 409);
    }
    if (!items.length) {
      throw new ShopifyCartError('Keine Artikel ausgewählt.', 400);
    }
    this.busy = true;
    try {
      await this.requestJson(shopifyRoute('cart/add.js', this.rootOverride), {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
      return await this.getCart();
    } finally {
      this.busy = false;
    }
  }

  async changeLineQuantity(lineKey: string, quantity: number): Promise<ShopifyCartState> {
    if (this.busy) {
      throw new ShopifyCartError('Eine Warenkorb-Aktion läuft bereits.', 409);
    }
    this.busy = true;
    try {
      return await this.requestJson<ShopifyCartState>(
        shopifyRoute('cart/change.js', this.rootOverride),
        {
          method: 'POST',
          body: JSON.stringify({
            id: lineKey,
            quantity: Math.max(0, Math.floor(quantity)),
          }),
        }
      );
    } finally {
      this.busy = false;
    }
  }

  async removeLine(lineKey: string): Promise<ShopifyCartState> {
    return this.changeLineQuantity(lineKey, 0);
  }

  getCheckoutUrl(): string {
    return shopifyRoute('checkout', this.rootOverride);
  }
}
