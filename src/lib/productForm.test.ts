import test from 'node:test';
import assert from 'node:assert/strict';
import { bindProductFormsInRoot, ProductVariantJson } from './productForm';
import { formatShopifyMoney, ShopifyAddItemInput, ShopifyCartState } from './shopifyCart';

type Listener = (ev: FakeEvent) => void;

class FakeEvent {
  type: string;
  target: FakeElement | null = null;
  defaultPrevented = false;
  constructor(type: string) {
    this.type = type;
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
}

class FakeElement {
  tagName: string;
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  listeners = new Map<string, Listener[]>();
  textContent = '';
  hidden = false;
  disabled = false;
  value = '';
  private _src = '';
  private _alt = '';

  constructor(tagName: string, attrs: Record<string, string | boolean> = {}) {
    this.tagName = tagName.toUpperCase();
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false) continue;
      if (k === 'hidden' && v === true) {
        this.hidden = true;
        this.attributes.set('hidden', '');
      } else if (k === 'disabled' && v === true) {
        this.disabled = true;
        this.attributes.set('disabled', '');
      } else if (k === 'value') {
        this.value = String(v);
        this.attributes.set('value', String(v));
      } else if (k === 'src') {
        this._src = String(v);
        this.attributes.set('src', String(v));
      } else if (k === 'alt') {
        this._alt = String(v);
        this.attributes.set('alt', String(v));
      } else {
        this.attributes.set(k, String(v));
        if (k.startsWith('data-')) {
          const camel = k
            .slice(5)
            .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
          this.dataset[camel] = String(v);
        }
      }
    }
  }

  get src(): string {
    return this._src;
  }
  set src(val: string) {
    this._src = val;
    this.attributes.set('src', val);
  }

  get alt(): string {
    return this._alt;
  }
  set alt(val: string) {
    this._alt = val;
    this.attributes.set('alt', val);
  }

  getAttribute(name: string): string | null {
    return this.attributes.has(name) ? this.attributes.get(name)! : null;
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
  }

  append(...nodes: FakeElement[]) {
    for (const child of nodes) {
      child.parentElement = this;
      this.children.push(child);
    }
    return this;
  }

  matches(selector: string): boolean {
    return selector
      .split(',')
      .map((s) => s.trim())
      .some((part) => this.matchesSingle(part));
  }

  private matchesSingle(part: string): boolean {
    const classMatch = part.match(/^\.([\w-]+)$/);
    if (classMatch) {
      const cls = (this.getAttribute('class') || '').split(/\s+/);
      return cls.includes(classMatch[1]);
    }
    const attrEq = part.match(/^([a-z]+)?\[([\w-]+)="([^"]*)"\]$/i);
    if (attrEq) {
      const [, tag, attr, val] = attrEq;
      if (tag && this.tagName !== tag.toUpperCase()) return false;
      return this.getAttribute(attr) === val;
    }
    const attrOnly = part.match(/^([a-z]+)?\[([\w-]+)\]$/i);
    if (attrOnly) {
      const [, tag, attr] = attrOnly;
      if (tag && this.tagName !== tag.toUpperCase()) return false;
      return this.attributes.has(attr);
    }
    return this.tagName === part.toUpperCase();
  }

  closest(selector: string): FakeElement | null {
    let cur: FakeElement | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector: string): FakeElement[] {
    const out: FakeElement[] = [];
    const walk = (node: FakeElement) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] || null;
  }

  addEventListener(type: string, cb: Listener) {
    const arr = this.listeners.get(type) || [];
    arr.push(cb);
    this.listeners.set(type, arr);
  }

  dispatchEvent(ev: FakeEvent) {
    if (!ev.target) ev.target = this;
    let cur: FakeElement | null = this;
    while (cur) {
      const cbs = cur.listeners.get(ev.type) || [];
      for (const cb of cbs) cb(ev);
      cur = cur.parentElement;
    }
  }
}

function buildProductSectionDom(sectionId: string, variants: ProductVariantJson[], defaultImg = 'https://cdn.shopify.com/default.jpg?width=1200') {
  const section = new FakeElement('section', {
    'data-gusto-product-section': '',
    'data-section-id': sectionId,
  });

  const mainImg = new FakeElement('img', {
    'data-product-main-image': '',
    'data-default-image-src': defaultImg,
    src: defaultImg,
    alt: 'Gusto Kaffee',
  });

  const first = variants[0];
  const priceEl = new FakeElement('span', { 'data-product-price': '' });
  priceEl.textContent = formatShopifyMoney(first.price, {
    moneyFormat: '{{amount_with_comma_separator}} €',
  });

  const compareEl = new FakeElement('span', {
    'data-product-compare-price': '',
    hidden: !(first.compare_at_price && first.compare_at_price > first.price),
  });
  if (first.compare_at_price && first.compare_at_price > first.price) {
    compareEl.textContent = formatShopifyMoney(first.compare_at_price, {
      moneyFormat: '{{amount_with_comma_separator}} €',
    });
  }

  const form = new FakeElement('form', {
    'data-gusto-product-form': '',
    action: '/cart/add',
    method: 'post',
  });

  const script = new FakeElement('script', {
    type: 'application/json',
    'data-product-variants': '',
  });
  script.textContent = JSON.stringify(variants);

  const variantInput = new FakeElement('input', {
    type: 'hidden',
    name: 'id',
    value: String(first.id),
  });

  const select = new FakeElement('select', {
    'data-product-option-select': '',
    value: first.options[0],
  });

  const qtyInput = new FakeElement('input', {
    type: 'number',
    name: 'quantity',
    value: '1',
  });

  const submitBtn = new FakeElement('button', {
    type: 'submit',
    'data-add-label': 'In den Warenkorb',
    'data-sold-out-label': 'Ausverkauft',
    'data-unavailable-label': 'Nicht verfügbar',
    disabled: !first.available,
  });
  submitBtn.textContent = first.available ? 'In den Warenkorb' : 'Ausverkauft';

  const errorEl = new FakeElement('div', {
    'data-product-error': '',
    hidden: true,
  });

  form.append(script, variantInput, select, qtyInput, submitBtn, errorEl);
  // Note: priceEl, compareEl, and mainImg intentionally sit OUTSIDE <form>, matching main-product.liquid!
  section.append(mainImg, priceEl, compareEl, form);

  return { section, mainImg, priceEl, compareEl, form, variantInput, select, qtyInput, submitBtn, errorEl };
}

test('bindProductFormsInRoot updates external price, compare-at price, availability, image, and cart submission for 250 g <-> 500 g', async () => {
  const page = new FakeElement('main');
  const addedCalls: ShopifyAddItemInput[][] = [];

  const variantsA: ProductVariantJson[] = [
    {
      id: 25001,
      title: '250 g',
      price: 690,
      compare_at_price: 850,
      available: true,
      featured_image: { src: 'https://cdn.shopify.com/pack-250g.jpg', alt: 'Beutel 250 g' },
      options: ['250 g'],
    },
    {
      id: 50002,
      title: '500 g',
      price: 1190,
      compare_at_price: null,
      available: true,
      featured_image: { src: 'https://cdn.shopify.com/pack-500g.jpg', alt: 'Beutel 500 g' },
      options: ['500 g'],
    },
    {
      id: 10003,
      title: '1000 g',
      price: 2190,
      compare_at_price: 2490,
      available: false,
      featured_image: null,
      options: ['1000 g'],
    },
  ];

  const variantsB: ProductVariantJson[] = [
    {
      id: 99001,
      title: 'Anderes Produkt',
      price: 1990,
      compare_at_price: null,
      available: true,
      featured_image: { src: 'https://cdn.shopify.com/other-product.jpg', alt: 'Other' },
      options: ['1 kg'],
    },
  ];

  const prodA = buildProductSectionDom('sec-a', variantsA, 'https://cdn.shopify.com/default-a.jpg');
  const prodB = buildProductSectionDom('sec-b', variantsB, 'https://cdn.shopify.com/other-product.jpg');
  page.append(prodA.section, prodB.section);

  bindProductFormsInRoot(page as unknown as ParentNode, {
    moneyConfig: {
      moneyFormat: '<span class="money">{{amount_with_comma_separator}} €</span>',
      currency: 'EUR',
      locale: 'de-DE',
    },
    addToCart: async (items) => {
      addedCalls.push(items);
      return {
        token: 'tok',
        currency: 'EUR',
        item_count: 1,
        original_total_price: 1190,
        total_discount: 0,
        total_price: 1190,
        items: [],
      } as ShopifyCartState;
    },
  });

  // Initial state: 250 g (6,90 €, compare 8,50 € visible)
  assert.equal(prodA.priceEl.textContent, '6,90 €');
  assert.equal(prodA.compareEl.hidden, false);
  assert.equal(prodA.compareEl.textContent, '8,50 €');
  assert.equal(prodA.variantInput.value, '25001');
  assert.equal(prodA.submitBtn.disabled, false);

  // Switch 250 g -> 500 g
  prodA.select.value = '500 g';
  prodA.select.dispatchEvent(new FakeEvent('change'));

  assert.equal(prodA.priceEl.textContent, '11,90 €');
  assert.equal(prodA.compareEl.hidden, true);
  assert.equal(prodA.variantInput.value, '50002');
  assert.equal(prodA.mainImg.src, 'https://cdn.shopify.com/pack-500g.jpg');
  assert.equal(prodA.mainImg.alt, 'Beutel 500 g');
  assert.equal(prodA.submitBtn.disabled, false);
  // Section B stays isolated
  assert.equal(prodB.priceEl.textContent, '19,90 €');
  assert.equal(prodB.mainImg.src, 'https://cdn.shopify.com/other-product.jpg');

  // Submit cart with 500 g selected (qty 2)
  prodA.qtyInput.value = '2';
  const submit500 = new FakeEvent('submit');
  prodA.form.dispatchEvent(submit500);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(submit500.defaultPrevented, true);
  assert.deepEqual(addedCalls[0], [{ id: 50002, quantity: 2 }]);

  // Switch 500 g -> 1000 g (sold out, compare price active, null featured_image -> default fallback)
  prodA.select.value = '1000 g';
  prodA.select.dispatchEvent(new FakeEvent('change'));

  assert.equal(prodA.priceEl.textContent, '21,90 €');
  assert.equal(prodA.compareEl.hidden, false);
  assert.equal(prodA.compareEl.textContent, '24,90 €');
  assert.equal(prodA.submitBtn.disabled, true);
  assert.equal(prodA.submitBtn.textContent, 'Ausverkauft');
  assert.equal(prodA.mainImg.src, 'https://cdn.shopify.com/default-a.jpg');

  // Switch back 1000 g -> 250 g
  prodA.select.value = '250 g';
  prodA.qtyInput.value = '1';
  prodA.select.dispatchEvent(new FakeEvent('change'));

  assert.equal(prodA.priceEl.textContent, '6,90 €');
  assert.equal(prodA.compareEl.hidden, false);
  assert.equal(prodA.compareEl.textContent, '8,50 €');
  assert.equal(prodA.variantInput.value, '25001');
  assert.equal(prodA.mainImg.src, 'https://cdn.shopify.com/pack-250g.jpg');
  assert.equal(prodA.submitBtn.disabled, false);
  assert.equal(prodA.submitBtn.textContent, 'In den Warenkorb');

  // Submit cart with 250 g selected
  prodA.form.dispatchEvent(new FakeEvent('submit'));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(addedCalls[1], [{ id: 25001, quantity: 1 }]);
});
