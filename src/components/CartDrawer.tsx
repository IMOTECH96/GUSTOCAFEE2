import { useState } from 'react';
import { Minus, Plus, Trash2, X, CheckCircle2, Coffee, Truck } from 'lucide-react';
import {
  BLENDS,
  FREE_SHIPPING_THRESHOLD,
  STORE_INFO,
} from '../data/blends';
import { formatEuro } from '../lib/math';
import { CartItem, computeCartSummary } from '../lib/commerce';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  pouchUrls: string[];
  onClose: () => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
}

export function CartDrawer({
  open,
  items,
  pouchUrls,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const summary = computeCartSummary(items);

  if (!open) return null;

  const progressPct = Math.min(
    100,
    Math.round((summary.subtotal / FREE_SHIPPING_THRESHOLD) * 100)
  );

  const handleCheckout = () => {
    if (items.length === 0) return;
    setOrderPlaced(true);
    onClearCart();
  };

  const handleClose = () => {
    setOrderPlaced(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label="Warenkorb"
      onClick={handleClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-[#f8f2ea] text-[#1d1a22] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        data-testid="cart-drawer"
      >
        <div className="flex items-center justify-between border-b border-black/10 px-6 py-5">
          <div>
            <h2 className="disp text-2xl tracking-tight">Warenkorb</h2>
            <p className="mono mt-0.5 text-xs uppercase tracking-wider text-black/60">
              {summary.totalCount} {summary.totalCount === 1 ? 'Artikel' : 'Artikel'} ·{' '}
              {STORE_INFO.brand}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-black/15 transition-colors hover:bg-black/5"
            aria-label="Warenkorb schließen"
          >
            <X size={18} />
          </button>
        </div>

        {items.length > 0 && !orderPlaced && (
          <div className="border-b border-black/8 bg-white/55 px-6 py-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1d1a22]">
                <Truck size={14} className="shrink-0" />
                {summary.freeShippingRemaining > 0 ? (
                  <>
                    Noch <strong className="mono">{formatEuro(summary.freeShippingRemaining)}</strong>{' '}
                    bis zum kostenlosen Versand
                  </>
                ) : (
                  <span className="font-semibold text-[#2c6e49]">
                    Kostenloser Versand aktiviert!
                  </span>
                )}
              </span>
              <span className="mono text-[11px] text-black/55">{progressPct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/10">
              <div
                className="h-full rounded-full bg-[#1d1a22] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {orderPlaced ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#1d1a22] text-[#f8f2ea]">
                <CheckCircle2 size={28} />
              </div>
              <h3 className="disp text-2xl">Grazie! Bestellung erfasst</h3>
              <p className="mt-2 max-w-xs text-sm text-black/70">
                Deine Bestellung wird aus unserem Lager in {STORE_INFO.street}, {STORE_INFO.city}{' '}
                umgehend versandfertig gemacht (1–3 Werktage).
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="mt-6 rounded-full bg-[#1d1a22] px-6 py-3 text-sm font-semibold text-[#f8f2ea]"
              >
                Weiter entdecken
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="disp text-xl text-black/75">Noch keine Artikel im Korb</p>
              <p className="mt-2 max-w-xs text-sm text-black/60">
                Wähle eine 1 kg Röstung im Shop, stelle dein individuelles 3er-Pack zusammen oder
                entdecke alle Produkte im Gesamtsortiment.
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => {
                const isCatalog = item.type === 'catalog';
                const leadIdx = item.blendIndices[0] ?? 0;
                const leadBlend = BLENDS[leadIdx];
                const thumbSrc = isCatalog ? item.imageUrl : pouchUrls[leadIdx];
                const isBroken = brokenThumbs[item.id];

                return (
                  <li
                    key={item.id}
                    className="flex gap-4 rounded-2xl border border-black/10 bg-white/75 p-4"
                  >
                    <div
                      className="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1.5"
                      style={{ background: isCatalog ? '#f1ede7' : leadBlend.color }}
                    >
                      {thumbSrc && !isBroken ? (
                        <img
                          src={thumbSrc}
                          alt={item.title}
                          referrerPolicy={isCatalog ? 'no-referrer' : undefined}
                          onError={() =>
                            setBrokenThumbs((prev) => ({ ...prev, [item.id]: true }))
                          }
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Coffee size={22} className="text-black/45" />
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold leading-snug">{item.title}</h3>
                          <p className="mono mt-0.5 text-xs text-black/60">
                            {item.subtitle ??
                              (item.type === 'bundle'
                                ? '3 × 1000 g Vorteils-Set'
                                : '1000 g Ganze Bohne')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          className="shrink-0 p-1 text-black/45 transition-colors hover:text-black"
                          aria-label={`${item.title} entfernen`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center gap-2 rounded-full border border-black/15 px-2 py-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, -1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/5"
                            aria-label={`Menge für ${item.title} verringern`}
                          >
                            <Minus size={13} />
                          </button>
                          <span className="mono w-5 text-center text-xs font-medium tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/5"
                            aria-label={`Menge für ${item.title} erhöhen`}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <span className="mono text-sm font-medium tabular-nums">
                          {formatEuro(item.unitPrice * item.qty)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {items.length > 0 && !orderPlaced && (
          <div className="border-t border-black/10 bg-white/75 px-6 py-5">
            {summary.bundleSavings > 0 && (
              <div className="mb-1.5 flex items-center justify-between text-xs text-[#9c4c1b]">
                <span className="mono uppercase tracking-wider">3er-Pack Ersparnis</span>
                <span className="mono font-medium tabular-nums">
                  −{formatEuro(summary.bundleSavings)}
                </span>
              </div>
            )}
            <div className="mb-1.5 flex items-center justify-between text-xs text-black/70">
              <span>Zwischensumme</span>
              <span className="mono font-medium tabular-nums">
                {formatEuro(summary.subtotal)}
              </span>
            </div>
            <div className="mb-3 flex items-center justify-between text-xs text-black/70">
              <span>Versand (ab €100 kostenlos)</span>
              <span className="mono font-medium tabular-nums">
                {summary.shipping === 0 ? 'Kostenlos' : formatEuro(summary.shipping)}
              </span>
            </div>
            <div className="mb-4 flex items-center justify-between border-t border-black/10 pt-3">
              <span className="text-sm font-bold">Gesamtsumme (inkl. MwSt.)</span>
              <span className="mono text-lg font-bold tabular-nums" data-testid="cart-total">
                {formatEuro(summary.total)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCheckout}
              className="w-full rounded-full bg-[#1d1a22] py-3.5 text-sm font-bold text-[#f8f2ea] transition-transform hover:scale-[1.01] active:scale-[0.99]"
            >
              Jetzt bestellen · {formatEuro(summary.total)}
            </button>
            <p className="mt-2.5 text-center text-[11px] leading-relaxed text-black/55">
              PayPal · Visa · Mastercard · Apple Pay · Google Pay · Lieferung 1–3 Werktage · 14 Tage
              Widerruf
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
