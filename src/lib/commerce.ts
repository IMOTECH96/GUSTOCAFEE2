import {
  BUNDLE_PRICE,
  BUNDLE_SAVINGS,
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING,
} from '../data/blends';

export interface CartItem {
  id: string;
  type: 'single' | 'bundle' | 'catalog';
  blendIndices: number[];
  title: string;
  subtitle?: string;
  imageUrl?: string;
  unitPrice: number;
  qty: number;
}

export interface CartSummary {
  totalCount: number;
  subtotal: number;
  bundleSavings: number;
  shipping: number;
  freeShippingRemaining: number;
  total: number;
}

export function computeCartSummary(items: CartItem[]): CartSummary {
  let totalCount = 0;
  let subtotal = 0;
  let bundleSavings = 0;
  for (const item of items) {
    totalCount += item.qty;
    subtotal += item.unitPrice * item.qty;
    if (item.type === 'bundle') {
      bundleSavings += BUNDLE_SAVINGS * item.qty;
    }
  }
  const cleanSubtotal = Number(subtotal.toFixed(2));
  const qualifiesFree = cleanSubtotal === 0 || cleanSubtotal >= FREE_SHIPPING_THRESHOLD;
  const shipping = qualifiesFree ? 0 : STANDARD_SHIPPING;
  const freeShippingRemaining =
    cleanSubtotal === 0 || cleanSubtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : Number((FREE_SHIPPING_THRESHOLD - cleanSubtotal).toFixed(2));
  const total = Number((cleanSubtotal + shipping).toFixed(2));

  return {
    totalCount,
    subtotal: cleanSubtotal,
    bundleSavings: Number(bundleSavings.toFixed(2)),
    shipping,
    freeShippingRemaining,
    total,
  };
}

export function createBundleCartItem(blendIndices: number[], names: string[]): CartItem {
  const sortedKey = [...blendIndices].sort((a, b) => a - b).join('-');
  return {
    id: `bundle-${sortedKey}`,
    type: 'bundle',
    blendIndices: [...blendIndices],
    title: `3er-Probierpaket (${names.join(' · ')})`,
    subtitle: '3 × 1000 g Ganze Bohne',
    unitPrice: BUNDLE_PRICE,
    qty: 1,
  };
}

export function createCatalogCartItem(product: {
  id: string;
  title: string;
  category: string;
  brand: string;
  price: number;
  imageUrl: string;
}): CartItem {
  return {
    id: `catalog-${product.id}`,
    type: 'catalog',
    blendIndices: [],
    title: product.title,
    subtitle: `${product.brand} · ${product.category}`,
    imageUrl: product.imageUrl,
    unitPrice: product.price,
    qty: 1,
  };
}
