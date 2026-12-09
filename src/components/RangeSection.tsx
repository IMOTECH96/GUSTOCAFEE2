import { useEffect, useRef, useState } from 'react';
import { Check, Phone, X } from 'lucide-react';
import { BLENDS, BUNDLE_PRICE, BUNDLE_SAVINGS, STORE_INFO } from '../data/blends';
import { formatEuro, mixHex } from '../lib/math';

interface RangeSectionProps {
  sectionRef: React.RefObject<HTMLElement | null>;
  activeIndex: number;
  pouchUrls: string[];
  reducedMotion: boolean;
  onBuyBundle: (
    blendIndices: number[],
    slotEls: HTMLElement[],
    onFlyComplete: () => void
  ) => void;
  onOpenStoreModal: () => void;
  onOpenCatalog: () => void;
}

const SLOT_COORDS: Array<{ left: string; top: string }> = [
  { left: '50.2%', top: '37%' },
  { left: '34.8%', top: '59.3%' },
  { left: '64.8%', top: '59.3%' },
];

export function RangeSection({
  sectionRef,
  activeIndex,
  pouchUrls,
  reducedMotion,
  onBuyBundle,
  onOpenStoreModal,
  onOpenCatalog,
}: RangeSectionProps) {
  const [revealed, setRevealed] = useState(false);
  const [slots, setSlots] = useState<Array<number | null>>([null, null, null]);
  const [glowColor, setGlowColor] = useState('#eb9c5a');
  const [pulseKey, setPulseKey] = useState(0);
  const [addedState, setAddedState] = useState(false);
  const touchedRef = useRef(false);
  const autoFilledRef = useRef(false);
  const slotImgRefs = useRef<Array<HTMLImageElement | null>>([null, null, null]);

  // Line-by-line reveal + initial 3-pack auto-fill on first 30% visibility
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setRevealed(true);
          if (!autoFilledRef.current && !touchedRef.current) {
            autoFilledRef.current = true;
            const picks = [
              activeIndex,
              (activeIndex + 1) % BLENDS.length,
              (activeIndex + 2) % BLENDS.length,
            ];
            if (reducedMotion) {
              setSlots(picks);
              setGlowColor(BLENDS[picks[2]].color);
            } else {
              [250, 410, 570].forEach((delay, sIdx) => {
                window.setTimeout(() => {
                  if (touchedRef.current) return;
                  setSlots((prev) => {
                    const next = [...prev];
                    next[sIdx] = picks[sIdx];
                    return next;
                  });
                  setGlowColor(BLENDS[picks[sIdx]].color);
                  setPulseKey((k) => k + 1);
                }, delay);
              });
            }
          }
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [sectionRef, activeIndex, reducedMotion]);

  const handleRemoveSlot = (slotIdx: number) => {
    touchedRef.current = true;
    setSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = null;
      return next;
    });
    setPulseKey((k) => k + 1);
  };

  const handlePickBlend = (blendIdx: number) => {
    touchedRef.current = true;
    const emptyIdx = slots.findIndex((s) => s === null);
    if (emptyIdx === -1) return;
    setSlots((prev) => {
      const next = [...prev];
      next[emptyIdx] = blendIdx;
      return next;
    });
    setGlowColor(BLENDS[blendIdx].color);
    setPulseKey((k) => k + 1);
  };

  const remaining = slots.filter((s) => s === null).length;
  const isFull = remaining === 0;

  const handleBuyClick = () => {
    if (!isFull || addedState) return;
    const picked = slots as number[];
    const sourceEls = slotImgRefs.current.filter(
      (el): el is HTMLImageElement => Boolean(el)
    );
    touchedRef.current = true;

    onBuyBundle(picked, sourceEls, () => {});
    window.setTimeout(() => {
      setSlots([null, null, null]);
      setAddedState(true);
      window.setTimeout(() => {
        setAddedState(false);
      }, 1600);
    }, 60);
  };

  // Blend glow color at 0.72 opacity
  const glowRgba = `${mixHex(glowColor, glowColor, 0)}b8`;

  return (
    <section id="range" ref={sectionRef} data-testid="range-section">
      <div
        key={pulseKey}
        className={`range-glow ${pulseKey > 0 ? 'pulse' : ''}`}
        style={{ ['--g' as string]: glowRgba }}
      >
        {SLOT_COORDS.map((coord, slotIdx) => {
          const blendIdx = slots[slotIdx];
          const blend = blendIdx !== null ? BLENDS[blendIdx] : null;
          return (
            <div
              key={slotIdx}
              className="slot-box"
              style={{ left: coord.left, top: coord.top }}
            >
              {blend && pouchUrls[blend.index] && (
                <img
                  ref={(el) => {
                    slotImgRefs.current[slotIdx] = el;
                  }}
                  src={pouchUrls[blend.index]}
                  alt={blend.name}
                  className="slot-pack"
                />
              )}
              {blend && (
                <button
                  type="button"
                  className="slot-btn filled"
                  aria-label={`${blend.name} aus Paket-Platz ${slotIdx + 1} entfernen`}
                  onClick={() => handleRemoveSlot(slotIdx)}
                >
                  <X size={16} strokeWidth={2.2} />
                </button>
              )}
              {!blend && (
                <span
                  className="slot-btn pointer-events-none opacity-65"
                  aria-hidden="true"
                >
                  <X size={16} strokeWidth={2.2} />
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="range-grid">
        <div>
          <h2 className={`range-head disp ${revealed ? 'revealed' : ''}`}>
            <span className="line-mask">
              <span className="line-inner">BAU DEIN</span>
            </span>
            <span className="line-mask">
              <span className="line-inner" style={{ transitionDelay: '80ms' }}>
                <span className="num-pill">3</span>ER PACK &amp;
              </span>
            </span>
            <span className="line-mask">
              <span className="line-inner" style={{ transitionDelay: '160ms' }}>
                SPAR {formatEuro(BUNDLE_SAVINGS)}
              </span>
            </span>
          </h2>

          <div className="thumbs" role="group" aria-label="Sorten für das 3er-Paket wählen">
            {BLENDS.map((blend, idx) => {
              const count = slots.filter((s) => s === idx).length;
              return (
                <button
                  key={blend.id}
                  type="button"
                  className="thumb-btn"
                  data-testid={`builder-thumb-${idx}`}
                  aria-label={`${blend.name} zum 3er-Paket hinzufügen`}
                  onClick={() => handlePickBlend(idx)}
                >
                  <span className="thumb-square" style={{ background: blend.color }}>
                    {pouchUrls[idx] && (
                      <img src={pouchUrls[idx]} alt="" className="thumb-pack" />
                    )}
                    {count > 0 && (
                      <span className="thumb-count" aria-label={`${count} mal gewählt`}>
                        {count === 1 ? <Check size={13} strokeWidth={2.6} /> : count}
                      </span>
                    )}
                  </span>
                  <span className="thumb-label">{blend.name}</span>
                </button>
              );
            })}
          </div>

          <button
            id="buy"
            type="button"
            className={addedState ? 'added' : ''}
            disabled={!isFull && !addedState}
            onClick={handleBuyClick}
          >
            {addedState ? (
              <span>Im Warenkorb</span>
            ) : isFull ? (
              <>
                <span>In den Warenkorb</span>
                <span className="buy-price tabular-nums">{formatEuro(BUNDLE_PRICE)}</span>
              </>
            ) : (
              <>
                <span>Noch {remaining} wählen</span>
                <span className="buy-price tabular-nums">{formatEuro(BUNDLE_PRICE)}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Authentic Gusto Caffè Store & Impressum footer strip */}
      <footer className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#f8f2ea]/65">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-[#f8f2ea]">{STORE_INFO.brand}</span>
          <span aria-hidden="true">·</span>
          <span>{STORE_INFO.address}</span>
          <span aria-hidden="true">·</span>
          <a
            href={`tel:${STORE_INFO.landline.replace(/\s+/g, '')}`}
            className="mono inline-flex items-center gap-1.5 text-[#f8f2ea]/85 hover:text-[#f8f2ea]"
          >
            <Phone size={12} />
            {STORE_INFO.landline}
          </a>
          <span aria-hidden="true">·</span>
          <a
            href={`mailto:${STORE_INFO.email}`}
            className="mono text-[#f8f2ea]/85 hover:text-[#f8f2ea]"
          >
            {STORE_INFO.email}
          </a>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onOpenCatalog}
            className="underline decoration-white/30 underline-offset-4 hover:text-[#f8f2ea]"
          >
            Gesamtsortiment
          </button>
          <button
            type="button"
            onClick={onOpenStoreModal}
            className="underline decoration-white/30 underline-offset-4 hover:text-[#f8f2ea]"
          >
            Store &amp; Impressum
          </button>
          <span className="mono">© {new Date().getFullYear()} Gusto Caffè</span>
        </div>
      </footer>
    </section>
  );
}
