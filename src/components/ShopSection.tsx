import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { BLENDS } from '../data/blends';
import { formatEuro } from '../lib/math';

interface ShopSectionProps {
  sectionRef: React.RefObject<HTMLElement | null>;
  cardsStripRef: React.RefObject<HTMLDivElement | null>;
  pkRefs: React.MutableRefObject<Array<HTMLImageElement | null>>;
  activeIndex: number;
  pouchUrls: string[];
  reducedMotion: boolean;
  catalogCount: number;
  onCardHoverTilt: (index: number | null, tx: number, ty: number) => void;
  onPokePack: (index: number) => void;
  onAddSingleToCart: (blendIndex: number, sourceEl: HTMLElement) => void;
  onOpenCatalog: () => void;
}

export function ShopSection({
  sectionRef,
  cardsStripRef,
  pkRefs,
  activeIndex,
  pouchUrls,
  reducedMotion,
  catalogCount,
  onCardHoverTilt,
  onPokePack,
  onAddSingleToCart,
  onOpenCatalog,
}: ShopSectionProps) {
  const [revealed, setRevealed] = useState(false);
  const [pressedIdx, setPressedIdx] = useState<number | null>(null);
  const [cardTilts, setCardTilts] = useState<Record<number, { rx: number; ry: number }>>({});
  const finePointerRef = useRef(
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches
  );

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (reducedMotion) {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.18 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [sectionRef, reducedMotion]);

  const handleCardPointerMove = (idx: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (!finePointerRef.current || reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setCardTilts((prev) => ({
      ...prev,
      [idx]: { rx: -y * 12, ry: x * 12 },
    }));
    onCardHoverTilt(idx, x, y);
  };

  const handleCardPointerLeave = (idx: number) => {
    setPressedIdx((p) => (p === idx ? null : p));
    setCardTilts((prev) => {
      if (!(idx in prev)) return prev;
      const next = { ...prev };
      delete next[idx];
      return next;
    });
    onCardHoverTilt(null, 0, 0);
  };

  const handlePackClick = (idx: number) => {
    onPokePack(idx);
    if (idx !== activeIndex && !reducedMotion) {
      const pk = pkRefs.current[idx];
      pk?.animate(
        [
          { transform: 'translateX(-50%) translateZ(30px) scale(1, 1)' },
          { offset: 0.3, transform: 'translateX(-50%) translateZ(30px) scale(1.06, 0.93)' },
          { offset: 0.6, transform: 'translateX(-50%) translateZ(30px) scale(0.97, 1.04)' },
          { transform: 'translateX(-50%) translateZ(30px) scale(1, 1)' },
        ],
        { duration: 500, easing: 'ease-out' }
      );
    }
  };

  return (
    <section id="shop" ref={sectionRef} data-testid="shop-section">
      <h2 className={`shop-head disp ${revealed ? 'revealed' : ''}`}>
        <span className="line-mask">
          <span className="line-inner">GREIF ZU</span>
        </span>
        <span className="line-mask">
          <span className="line-inner" style={{ transitionDelay: '80ms' }}>
            EINER PACKUNG
          </span>
        </span>
      </h2>

      <p className={`shop-cap ${revealed ? 'revealed' : ''}`}>
        Fünf Top-Röstungen direkt hier. Oder entdecke Pads, Kapseln &amp; ESE-Maschinen im
        Gesamtsortiment.
      </p>

      <div ref={cardsStripRef} className={`cards ${revealed ? 'revealed' : ''}`}>
        {BLENDS.map((blend, idx) => {
          const isLive = idx === activeIndex;
          const tilt = cardTilts[idx];
          const isPressed = pressedIdx === idx;
          const splitSpace = blend.name.indexOf(' ');
          const line1 = splitSpace > 0 ? blend.name.slice(0, splitSpace) : blend.name;
          const line2 = splitSpace > 0 ? blend.name.slice(splitSpace + 1) : '';

          let transformStr = revealed ? 'translateY(0)' : 'translateY(28px)';
          if (tilt) {
            transformStr = `translateY(-8px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)${
              isPressed ? ' scale(0.97)' : ''
            }`;
          } else if (isPressed) {
            transformStr = 'scale(0.97)';
          }

          return (
            <div
              key={blend.id}
              data-testid={`shop-card-${idx}`}
              className={`card ${isLive ? 'live' : ''}`}
              style={{
                background: blend.color,
                transitionDelay: tilt || isPressed ? '0ms' : `${idx * 80}ms`,
                transform: transformStr,
                boxShadow: tilt
                  ? '0 24px 40px -18px rgba(40, 30, 20, 0.35)'
                  : 'none',
              }}
              onPointerMove={(e) => handleCardPointerMove(idx, e)}
              onPointerLeave={() => handleCardPointerLeave(idx)}
              onPointerDown={() => setPressedIdx(idx)}
              onPointerUp={() => setPressedIdx(null)}
              onClick={() => handlePackClick(idx)}
            >
              <h3 className="card-title disp">
                <span className="block">{line1}</span>
                {line2 && <span className="block">{line2}</span>}
              </h3>

              {pouchUrls[idx] && (
                <img
                  ref={(el) => {
                    pkRefs.current[idx] = el;
                  }}
                  src={pouchUrls[idx]}
                  alt={`${blend.name} 1000g Kaffeepackung`}
                  className="pk"
                />
              )}

              <span className="card-price tabular-nums">{formatEuro(blend.price)}</span>

              <button
                type="button"
                className="card-add"
                aria-label={`Eine Packung ${blend.name} in den Warenkorb legen`}
                onClick={(e) => {
                  e.stopPropagation();
                  const srcEl = pkRefs.current[idx] || e.currentTarget;
                  onAddSingleToCart(idx, srcEl);
                }}
              >
                <Plus size={18} strokeWidth={2.4} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-5">
        <p className="mono text-xs uppercase tracking-[0.12em] text-black/65">
          Caffè Borbone · Caffè Toraldo · Didiesse &amp; Aroma ESE
        </p>
        <button
          type="button"
          onClick={onOpenCatalog}
          data-testid="open-catalog-btn"
          className="inline-flex items-center gap-2 rounded-full border border-black/20 bg-white/80 px-5 py-2.5 text-xs font-semibold text-[#1d1a22] transition-colors hover:bg-white"
        >
          Alle {catalogCount} Produkte im Gesamtsortiment
          <ArrowRight size={14} />
        </button>
      </div>
    </section>
  );
}
