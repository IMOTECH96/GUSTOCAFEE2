import {
  ShopifyAddItemInput,
  ShopifyCartError,
  ShopifyCartState,
  ShopifyMoneyConfig,
  findMatchingVariant,
  formatShopifyMoney,
} from './shopifyCart';

export interface ProductVariantJson {
  id: number;
  title: string;
  price: number;
  compare_at_price: number | null;
  available: boolean;
  featured_image?: { src?: string | null; alt?: string | null } | null;
  options: string[];
}

export interface ProductFormBindingsDeps {
  moneyConfig: ShopifyMoneyConfig;
  addToCart: (items: ShopifyAddItemInput[]) => Promise<ShopifyCartState>;
  onAddedToCart?: () => void;
}

export function resolveProductSectionContainer(form: HTMLFormElement): HTMLElement {
  return (
    form.closest<HTMLElement>('[data-gusto-product-section]') ||
    form.closest<HTMLElement>('[data-section-id], .shopify-section') ||
    form.closest<HTMLElement>('section') ||
    form.parentElement ||
    form
  );
}

export function bindSingleProductForm(
  form: HTMLFormElement,
  deps: ProductFormBindingsDeps
): { syncVariant: () => void } | null {
  if (form.dataset.gustoBound === '1') return null;

  const variantsJsonEl = form.querySelector<HTMLScriptElement>(
    'script[data-product-variants]'
  );
  if (!variantsJsonEl) return null;

  let variants: ProductVariantJson[] = [];
  try {
    variants = JSON.parse(variantsJsonEl.textContent || '[]');
  } catch {
    return null;
  }

  form.dataset.gustoBound = '1';

  const productSection = resolveProductSectionContainer(form);
  const variantInput = form.querySelector<HTMLInputElement>('input[name="id"]');
  const qtyInput = form.querySelector<HTMLInputElement>('input[name="quantity"]');
  const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');

  // Scope visual targets to this form's product section container (outside <form> in main-product.liquid),
  // never restricting exclusively to <form> or leaking across the whole document.
  const priceEl =
    form.querySelector<HTMLElement>('[data-product-price]') ||
    productSection.querySelector<HTMLElement>('[data-product-price]');
  const compareEl =
    form.querySelector<HTMLElement>('[data-product-compare-price]') ||
    productSection.querySelector<HTMLElement>('[data-product-compare-price]');
  const errorEl =
    form.querySelector<HTMLElement>('[data-product-error]') ||
    productSection.querySelector<HTMLElement>('[data-product-error]');
  const mainImg =
    form.querySelector<HTMLImageElement>('[data-product-main-image]') ||
    productSection.querySelector<HTMLImageElement>('[data-product-main-image]');

  const defaultImgSrc =
    mainImg?.dataset.defaultImageSrc || mainImg?.getAttribute('src') || '';
  const initialImgAlt = mainImg?.getAttribute('alt') || '';
  const initialVariantId = variantInput?.value || '';
  let lastSyncedVariantId: string | null = null;

  const formatMoney = (cents: number) =>
    formatShopifyMoney(cents, deps.moneyConfig);

  const syncVariant = () => {
    const selects = Array.from(
      form.querySelectorAll<HTMLSelectElement>('[data-product-option-select]')
    );
    const chosenOptions = selects.map((s) => s.value);
    const match = findMatchingVariant(variants, chosenOptions);

    if (!match) {
      if (variantInput) variantInput.value = '';
      if (priceEl) priceEl.textContent = '—';
      if (compareEl) {
        compareEl.textContent = '';
        compareEl.hidden = true;
      }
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
      lastSyncedVariantId = '';
      return;
    }

    const nextVariantId = String(match.id);
    const variantChanged =
      lastSyncedVariantId !== null
        ? nextVariantId !== lastSyncedVariantId
        : nextVariantId !== initialVariantId;
    lastSyncedVariantId = nextVariantId;

    if (errorEl) {
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
    if (variantInput) variantInput.value = nextVariantId;

    const priceCents = Number(match.price);
    if (priceEl && Number.isFinite(priceCents)) {
      priceEl.textContent = formatMoney(priceCents);
    }

    const compareCents =
      match.compare_at_price !== null && match.compare_at_price !== undefined
        ? Number(match.compare_at_price)
        : null;

    if (compareEl) {
      if (
        compareCents !== null &&
        Number.isFinite(compareCents) &&
        compareCents > priceCents
      ) {
        compareEl.textContent = formatMoney(compareCents);
        compareEl.hidden = false;
      } else {
        compareEl.textContent = '';
        compareEl.hidden = true;
      }
    }

    if (submitBtn) {
      submitBtn.disabled = !match.available;
      submitBtn.textContent = match.available
        ? submitBtn.dataset.addLabel || 'In den Warenkorb'
        : submitBtn.dataset.soldOutLabel || 'Ausverkauft';
    }

    if (mainImg && variantChanged) {
      const nextSrc = match.featured_image?.src || defaultImgSrc;
      if (nextSrc && mainImg.getAttribute('src') !== nextSrc) {
        mainImg.removeAttribute('srcset');
        mainImg.src = nextSrc;
      }
      if (match.featured_image?.alt) {
        mainImg.alt = match.featured_image.alt;
      } else if (!match.featured_image?.src && initialImgAlt) {
        mainImg.alt = initialImgAlt;
      }
    }
  };

  form.addEventListener('change', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.matches('[data-product-option-select]')) {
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
      await deps.addToCart([{ id: variantId, quantity: qty }]);
      deps.onAddedToCart?.();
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
  return { syncVariant };
}

export function bindProductFormsInRoot(
  root: ParentNode,
  deps: ProductFormBindingsDeps
): void {
  root
    .querySelectorAll<HTMLFormElement>('[data-gusto-product-form]')
    .forEach((form) => {
      bindSingleProductForm(form, deps);
    });
}
