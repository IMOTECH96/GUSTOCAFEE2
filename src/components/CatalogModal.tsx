import { useMemo, useState } from 'react';
import { Check, Coffee, ExternalLink, Plus, Search, X } from 'lucide-react';
import {
  CATALOG_CATEGORIES,
  CATALOG_PRODUCTS,
  CatalogCategory,
  CatalogProduct,
} from '../data/catalog';
import { STORE_INFO } from '../data/blends';
import { formatEuro } from '../lib/math';

interface CatalogModalProps {
  open: boolean;
  onClose: () => void;
  onAddProduct: (product: CatalogProduct) => void;
  onOpenCart: () => void;
  cartCount: number;
}

type CategoryFilter = 'Alle' | CatalogCategory;

export function CatalogModal({
  open,
  onClose,
  onAddProduct,
  onOpenCart,
  cartCount,
}: CatalogModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('Alle');
  const [query, setQuery] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATALOG_PRODUCTS.filter((item) => {
      if (selectedCategory !== 'Alle' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, query]);

  if (!open) return null;

  const categories: CategoryFilter[] = ['Alle', ...CATALOG_CATEGORIES];

  const handleAdd = (product: CatalogProduct) => {
    onAddProduct(product);
    setJustAddedId(product.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1100);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Gusto Caffè Gesamtsortiment"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-[#f8f2ea] text-[#1d1a22] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        data-testid="catalog-modal"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 px-6 py-5">
          <div>
            <p className="mono text-xs uppercase tracking-[0.16em] text-black/60">
              {STORE_INFO.brand} · Original Sortiment
            </p>
            <h2 className="disp mt-1 text-2xl sm:text-3xl">
              Gesamtsortiment ({CATALOG_PRODUCTS.length} Produkte)
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCart();
              }}
              className="rounded-full border border-black/15 bg-white/80 px-4 py-2 text-xs font-semibold transition-colors hover:bg-white"
            >
              Warenkorb ({cartCount})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-black/15 transition-colors hover:bg-black/5"
              aria-label="Katalog schließen"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-b border-black/10 bg-white/45 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex flex-wrap gap-1.5"
            role="tablist"
            aria-label="Produktkategorien"
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#1d1a22] text-[#f8f2ea]'
                      : 'border border-black/10 bg-white/80 text-[#1d1a22] hover:bg-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <label className="relative flex w-full items-center sm:w-64">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 text-black/45"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Sorte, Marke, System suchen..."
              aria-label="Produkte durchsuchen"
              className="w-full rounded-full border border-black/15 bg-white py-2 pl-9 pr-4 text-xs text-[#1d1a22] placeholder:text-black/45 focus:border-[#1d1a22] focus:outline-none"
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="disp text-xl text-black/75">Keine Produkte gefunden</p>
              <p className="mt-1.5 text-sm text-black/60">
                Bitte Suchbegriff anpassen oder eine andere Kategorie wählen.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const isBroken = brokenImages[product.id];
                const isJustAdded = justAddedId === product.id;

                return (
                  <article
                    key={product.id}
                    data-testid={`catalog-item-${product.id}`}
                    className="flex flex-col justify-between rounded-2xl border border-black/10 bg-white/80 p-4 transition-shadow hover:shadow-md"
                  >
                    <div>
                      <div className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-xl bg-[#f1ede7] p-3">
                        {!isBroken ? (
                          <img
                            src={product.imageUrl}
                            alt={product.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [product.id]: true }))
                            }
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-2 text-black/45">
                            <Coffee size={30} strokeWidth={1.6} />
                            <span className="mono text-[11px] uppercase tracking-wider">
                              {product.brand}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="mono text-[11px] uppercase tracking-wider text-black/55">
                          {product.brand}
                        </span>
                        <span className="rounded-md bg-[#f4d793]/70 px-2 py-0.5 text-[11px] font-semibold text-[#1d1a22]">
                          {product.category}
                        </span>
                      </div>

                      <h3 className="mt-1.5 line-clamp-2 text-sm font-bold leading-snug">
                        {product.title}
                      </h3>
                    </div>

                    <div className="mt-4 border-t border-black/8 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="mono text-base font-medium tabular-nums">
                          {formatEuro(product.price)}
                        </span>
                        <a
                          href={product.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-black/65 underline decoration-black/25 underline-offset-4 hover:text-black"
                        >
                          Bei gustocaffe.de
                          <ExternalLink size={12} />
                        </a>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAdd(product)}
                        className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold transition-colors ${
                          isJustAdded
                            ? 'bg-[#2c6e49] text-white'
                            : 'bg-[#1d1a22] text-[#f8f2ea] hover:bg-[#2f2a37]'
                        }`}
                      >
                        {isJustAdded ? (
                          <>
                            <Check size={14} strokeWidth={2.5} />
                            Hinzugefügt
                          </>
                        ) : (
                          <>
                            <Plus size={14} strokeWidth={2.5} />
                            In den Warenkorb
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
