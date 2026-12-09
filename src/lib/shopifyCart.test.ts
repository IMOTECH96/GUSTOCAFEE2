import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREDICTIVE_SEARCH_MAX_LIMIT,
  ShopifyCartClient,
  ShopifyCartError,
  aggregateBundleItems,
  buildPredictiveSearchUrl,
  buildStoreSearchPageUrl,
  fetchPredictiveSearchProducts,
  findMatchingVariant,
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

test('Predictive Search URL clamps limit to Shopify 1..10 range and builds /search link', () => {
  assert.equal(PREDICTIVE_SEARCH_MAX_LIMIT, 10);
  const clampedHigh = buildPredictiveSearchUrl('borbone', 24, '/de/');
  assert.ok(clampedHigh.includes('/de/search/suggest.json?'));
  assert.ok(clampedHigh.includes('resources[limit]=10'));
  assert.ok(!clampedHigh.includes('resources[limit]=24'));

  const clampedLow = buildPredictiveSearchUrl('ese', 0, '/');
  assert.ok(clampedLow.includes('resources[limit]=1'));

  assert.equal(
    buildStoreSearchPageUrl('borbone blu', '/de/'),
    '/de/search?q=borbone%20blu&type=product'
  );
});

test('fetchPredictiveSearchProducts parses results and throws ShopifyCartError on failure', async () => {
  const seenUrls: string[] = [];
  const okProducts = await fetchPredictiveSearchProducts('borbone', {
    limit: 24,
    root: '/',
    fetchImpl: (async (url: string | URL | Request) => {
      seenUrls.push(String(url));
      return new Response(
        JSON.stringify({
          resources: {
            results: {
              products: [{ id: 1, title: 'Borbone Blu', handle: 'borbone-blu', url: '/products/borbone-blu' }],
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
  });

  assert.equal(seenUrls.length, 1);
  assert.ok(seenUrls[0].includes('resources[limit]=10'));
  assert.equal(okProducts.length, 1);
  assert.equal(okProducts[0].handle, 'borbone-blu');

  await assert.rejects(
    () =>
      fetchPredictiveSearchProducts('borbone', {
        fetchImpl: (async () =>
          new Response(JSON.stringify({ message: 'Invalid limit' }), { status: 422 })) as typeof fetch,
      }),
    (err: unknown) => err instanceof ShopifyCartError && err.status === 422
  );

  await assert.rejects(
    () =>
      fetchPredictiveSearchProducts('borbone', {
        fetchImpl: (async () => {
          throw new Error('offline');
        }) as typeof fetch,
      }),
    (err: unknown) => err instanceof ShopifyCartError && err.status === 0
  );
});

test('findMatchingVariant requires exact option match and returns null on missing combination', () => {
  const variants = [
    { id: 101, options: ['1 kg', 'Bohnen'] },
    { id: 102, options: ['250 g', 'Gemahlen'] },
  ];

  assert.equal(findMatchingVariant(variants, ['1 kg', 'Bohnen'])?.id, 101);
  assert.equal(findMatchingVariant(variants, ['250 g', 'Gemahlen'])?.id, 102);
  assert.equal(findMatchingVariant(variants, ['1 kg', 'Gemahlen']), null);
  assert.equal(findMatchingVariant(variants, []), null);
  assert.equal(findMatchingVariant([{ id: 201, options: ['Default Title'] }], [])?.id, 201);
});
