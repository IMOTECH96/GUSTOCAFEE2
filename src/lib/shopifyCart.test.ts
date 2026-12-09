import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ShopifyCartClient,
  ShopifyCartError,
  aggregateBundleItems,
  formatShopifyMoney,
  shopifyRoute,
} from './shopifyCart';

test('shopifyRoute respects locale-aware root prefixes', () => {
  assert.equal(shopifyRoute('cart.js', '/'), '/cart.js');
  assert.equal(shopifyRoute('/cart/add.js', '/de/'), '/de/cart/add.js');
  assert.equal(shopifyRoute('checkout', '/en'), '/en/checkout');
});

test('formatShopifyMoney formats using shop moneyFormat and currency fallbacks', () => {
  assert.equal(
    formatShopifyMoney(1890, { moneyFormat: '€{{amount_with_comma_separator}}' }),
    '€18,90'
  );
  assert.equal(
    formatShopifyMoney(5190, { moneyFormat: '{{amount_with_comma_separator}} €' }),
    '51,90 €'
  );
  assert.equal(
    formatShopifyMoney(12000, { moneyFormat: '€{{amount_no_decimals}}' }),
    '€120'
  );
  const fallback = formatShopifyMoney(1990, { currency: 'EUR', locale: 'de-DE' });
  assert.ok(fallback.includes('19,90'));
});

test('aggregateBundleItems groups repeated variants and validates stock/ids', () => {
  const items = aggregateBundleItems([
    { variantId: 1001, title: 'BORBONE ROSSA', priceCents: 1790, available: true },
    { variantId: 1001, title: 'BORBONE ROSSA', priceCents: 1790, available: true },
    { variantId: 1002, title: 'BORBONE BLU', priceCents: 1890, available: true },
  ]);

  assert.equal(items.length, 2);
  assert.equal(items[0].id, 1001);
  assert.equal(items[0].quantity, 2);
  assert.equal(items[1].id, 1002);
  assert.equal(items[1].quantity, 1);
  assert.equal(
    items[0].properties?.Auswahl,
    'BORBONE ROSSA · BORBONE ROSSA · BORBONE BLU'
  );

  assert.throws(
    () =>
      aggregateBundleItems([
        { variantId: 1003, title: 'AUSVERKAUFT', priceCents: 1990, available: false },
      ]),
    ShopifyCartError
  );
});

test('ShopifyCartClient sends line key on change and surfaces 422 stock errors', async () => {
  const calls: Array<{ url: string; method?: string; body?: string }> = [];
  const mockCart = {
    token: 't1',
    currency: 'EUR',
    item_count: 1,
    original_total_price: 1890,
    total_discount: 0,
    total_price: 1890,
    items: [
      {
        id: 1002,
        key: '1002:abc123',
        product_id: 500,
        variant_id: 1002,
        title: 'Borbone Blu 1kg',
        product_title: 'Borbone Blu',
        variant_title: '1 kg',
        quantity: 1,
        price: 1890,
        original_price: 1890,
        final_price: 1890,
        line_price: 1890,
        original_line_price: 1890,
        final_line_price: 1890,
        line_level_total_discount: 0,
        url: '/products/borbone-blu',
        image: null,
        properties: null,
        handle: 'borbone-blu',
      },
    ],
  };

  const client = new ShopifyCartClient({
    root: '/de/',
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: String(url),
        method: init?.method,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });
      if (String(url).endsWith('/cart/add.js') && typeof init?.body === 'string' && init.body.includes('9999')) {
        return new Response(
          JSON.stringify({
            status: 422,
            message: 'Cart Error',
            description: 'Alle verfügbaren Artikel wurden bereits hinzugefügt.',
          }),
          { status: 422, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify(mockCart), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch,
  });

  const added = await client.addItems([{ id: 1002, quantity: 1 }]);
  assert.equal(added.item_count, 1);
  assert.equal(calls[0].url, '/de/cart/add.js');
  assert.equal(calls[1].url, '/de/cart.js');

  await client.changeLineQuantity('1002:abc123', 2);
  assert.equal(calls[2].url, '/de/cart/change.js');
  assert.deepEqual(JSON.parse(calls[2].body || '{}'), {
    id: '1002:abc123',
    quantity: 2,
  });

  await assert.rejects(
    () => client.addItems([{ id: 9999, quantity: 1 }]),
    (err: unknown) =>
      err instanceof ShopifyCartError &&
      err.status === 422 &&
      err.message.includes('bereits hinzugefügt')
  );
  assert.equal(client.isBusy(), false);
});
