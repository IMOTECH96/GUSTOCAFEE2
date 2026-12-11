import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BLENDS } from '../data/blends';
import { computeMobileHeroTitleLayout, computeTitleFontSize } from '../lib/packGeometry';

interface HeroSectionProps {
  sectionRef: React.RefObject<HTMLElement | null>;
  revealRef: React.RefObject<HTMLDivElement | null>;
  arcHitRef: React.RefObject<HTMLDivElement | null>;
  entered: boolean;
  activeIndex: number;
  swapDirection: 1 | -1;
  swapVersion: number;
  autoplay: boolean;
  reducedMotion: boolean;
  overPack: boolean;
  bitUrls: string[];
  onNext: () => void;
  onToggleAutoplay: () => void;
}

interface FloatingBitConfig {
  xFrac: number;
  yFrac: number;
  baseU: number;
  rot: number;
  bitIndex: number;
  hideOnMobile?: boolean;
}

const FLOATING_BITS: FloatingBitConfig[] = [
  { xFrac: 0.12, yFrac: 0.2, baseU: 120, rot: -18, bitIndex: 0 },
  { xFrac: 0.86, yFrac: 0.18, baseU: 96, rot: 22, bitIndex: 2, hideOnMobile: true },
  { xFrac: 0.07, yFrac: 0.74, baseU: 84, rot: 12, bitIndex: 3 },
  { xFrac: 0.655, yFrac: 0.15, baseU: 78, rot: -10, bitIndex: 4, hideOnMobile: true },
  { xFrac: 0.205, yFrac: 0.885, baseU: 70, rot: 30, bitIndex: 1, hideOnMobile: true },
];

export function HeroSection({
  sectionRef,
  revealRef,
  arcHitRef,
  entered,
  activeIndex,
  swapDirection,
  swapVersion,
  autoplay,
  reducedMotion,
  overPack,
  bitUrls,
  onNext,
  onToggleAutoplay,
}: HeroSectionProps) {
  const stackRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const counterRef = useRef<HTMLDivElement | null>(null);
  const bitRefs = useRef<Array<HTMLImageElement | null>>([]);
  const [displayedTitle, setDisplayedTitle] = useState(BLENDS[activeIndex].name);
  const [displayedCounter, setDisplayedCounter] = useState(
    String(activeIndex + 1).padStart(2, '0')
  );
  const [titleFontSize, setTitleFontSize] = useState<string>('calc(96 * var(--u))');
  const [titleLineHeight, setTitleLineHeight] = useState<string>('');
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 820 : false
  );

  // Measure and fit title so long blend names never collide with #play, pack, nav pill, or counter
  const updateTitleSize = (name: string) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const heroHeight = sectionRef.current?.offsetHeight || vh;
    const mobile = vw < 820;
    setIsMobile(mobile);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.font = '400 100px "Archivo Black", sans-serif';

    if (mobile) {
      let measuredNavReserve: number | undefined;
      const navPill = document.querySelector<HTMLElement>('.nav-pill');
      if (navPill) {
        const pillRect = navPill.getBoundingClientRect();
        if (pillRect.height > 0 && pillRect.top > heroHeight * 0.5) {
          measuredNavReserve = Math.max(68, Math.ceil(heroHeight - pillRect.top + 14));
        }
      }

      const layout = computeMobileHeroTitleLayout({
        name,
        viewportWidth: vw,
        viewportHeight: heroHeight,
        hasNextButton: BLENDS.length > 1,
        navBottomReservePx: measuredNavReserve,
        measureWidthAt100Px: (text) => ctx.measureText(text).width,
      });

      if (stackRef.current) {
        stackRef.current.style.setProperty('--hero-play-size', `${layout.playSizePx}px`);
        stackRef.current.style.setProperty('--hero-stack-gap', `${layout.stackGapPx}px`);
        stackRef.current.style.bottom =
          measuredNavReserve !== undefined
            ? `${layout.bottomReservePx}px`
            : `calc(${layout.bottomReservePx}px + env(safe-area-inset-bottom, 0px))`;
      }

      let fittedPx = layout.fontSizePx;
      const titleEl = titleRef.current;
      if (titleEl) {
        titleEl.style.lineHeight = String(layout.lineHeight);
        titleEl.style.fontSize = `${fittedPx.toFixed(1)}px`;
        for (let i = 0; i < 16; i++) {
          const rect = titleEl.getBoundingClientRect();
          const fitsHeight = rect.height <= layout.availableTitleHeightPx + 1;
          const fitsWidth = titleEl.scrollWidth <= titleEl.clientWidth + 1;
          if ((fitsHeight && fitsWidth) || fittedPx <= 15) break;
          fittedPx = Math.max(15, fittedPx - 1);
          titleEl.style.fontSize = `${fittedPx.toFixed(1)}px`;
        }
      }

      setTitleLineHeight(String(layout.lineHeight));
      setTitleFontSize(`${fittedPx.toFixed(1)}px`);
    } else {
      if (stackRef.current) {
        stackRef.current.style.removeProperty('--hero-play-size');
        stackRef.current.style.removeProperty('--hero-stack-gap');
        stackRef.current.style.bottom = '';
      }
      const u = Math.min(vw / 1440, vh / 900);
      const measured = ctx.measureText(name).width;
      const px = computeTitleFontSize(96 * u, 760 * u, measured);
      setTitleLineHeight('');
      setTitleFontSize(`${px.toFixed(1)}px`);
    }
  };

  useLayoutEffect(() => {
    updateTitleSize(displayedTitle);
  }, [displayedTitle]);

  useEffect(() => {
    const onResize = () => updateTitleSize(displayedTitle);
    window.addEventListener('resize', onResize);
    document.fonts?.ready.then(() => updateTitleSize(displayedTitle));
    return () => window.removeEventListener('resize', onResize);
  }, [displayedTitle]);

  // Title letter-rise + Counter crossfade on recipe swap
  const prevSwapRef = useRef(swapVersion);
  useEffect(() => {
    if (prevSwapRef.current === swapVersion) return;
    prevSwapRef.current = swapVersion;

    const nextName = BLENDS[activeIndex].name;
    const nextCount = String(activeIndex + 1).padStart(2, '0');

    if (reducedMotion) {
      setDisplayedTitle(nextName);
      setDisplayedCounter(nextCount);
      return;
    }

    const dir = swapDirection;

    // 1. Counter soft crossfade
    const cEl = counterRef.current;
    if (cEl) {
      cEl.animate(
        [
          { translate: '0 0px', opacity: 1 },
          { translate: '0 -10px', opacity: 0 },
        ],
        { duration: 220, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' }
      );
      window.setTimeout(() => {
        setDisplayedCounter(nextCount);
        cEl.animate(
          [
            { translate: '0 14px', opacity: 0 },
            { translate: '0 0px', opacity: 1 },
          ],
          { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
      }, 60);
    } else {
      setDisplayedCounter(nextCount);
    }

    // 2. Title letter rise-out -> swap -> rise-in
    const titleEl = titleRef.current;
    if (!titleEl) {
      setDisplayedTitle(nextName);
      return;
    }

    const oldChars = Array.from(titleEl.querySelectorAll<HTMLElement>('.title-char'));
    oldChars.forEach((ch, idx) => {
      ch.animate(
        [
          { transform: 'translateY(0%)', opacity: 1 },
          { transform: `translateY(${dir > 0 ? '-110%' : '110%'})`, opacity: 0 },
        ],
        {
          duration: 300,
          delay: idx * 11,
          easing: 'cubic-bezier(0.45, 0, 0.75, 0.3)',
          fill: 'forwards',
        }
      );
    });

    const swapDelay = 120;
    const timer = window.setTimeout(() => {
      setDisplayedTitle(nextName);
      requestAnimationFrame(() => {
        const newChars = Array.from(
          titleRef.current?.querySelectorAll<HTMLElement>('.title-char') ?? []
        );
        newChars.forEach((ch, idx) => {
          ch.animate(
            [
              { transform: `translateY(${dir > 0 ? '110%' : '-110%'})`, opacity: 0 },
              { transform: 'translateY(0%)', opacity: 1 },
            ],
            {
              duration: 620,
              delay: idx * 22,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'both',
            }
          );
        });
      });
    }, swapDelay);

    return () => window.clearTimeout(timer);
  }, [swapVersion, activeIndex, swapDirection, reducedMotion]);

  // Floating ingredient bits fade + eternal drift after entrance
  useEffect(() => {
    if (!entered) return;
    const anims: Animation[] = [];
    bitRefs.current.forEach((el, i) => {
      if (!el) return;
      if (reducedMotion) {
        el.style.opacity = '0.55';
        return;
      }
      const fade = el.animate([{ opacity: 0 }, { opacity: 0.6 }], {
        duration: 900,
        delay: 300 + 90 * i,
        fill: 'forwards',
        easing: 'ease-out',
      });
      const dx = (i % 2 === 0 ? 1 : -1) * (12 + (i % 3));
      const dy = -(22 + 3 * i);
      const rot = (i % 2 === 0 ? 1 : -1) * (10 + (i % 3));
      const drift = el.animate(
        [
          { transform: 'translate(0px, 0px) rotate(0deg)' },
          { transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg)` },
          { transform: 'translate(0px, 0px) rotate(0deg)' },
        ],
        {
          duration: 7000 + 900 * i,
          iterations: Infinity,
          easing: 'ease-in-out',
          composite: 'add',
        }
      );
      anims.push(fade, drift);
    });
    return () => {
      anims.forEach((a) => a.cancel());
    };
  }, [entered, reducedMotion, bitUrls.length]);

  const words = displayedTitle.trim().split(/\s+/).filter(Boolean);
  const activeBlend = BLENDS[activeIndex];

  return (
    <section
      id="flavors"
      ref={sectionRef}
      data-testid="hero-section"
      data-active-blend={activeBlend.id}
    >
      <div ref={revealRef} className="reveal" aria-hidden="true" />
      <div className={`rings ${entered ? 'entered' : ''}`} aria-hidden="true" />

      <div className="bits" aria-hidden="true">
        {FLOATING_BITS.map((cfg, i) => {
          if (isMobile && cfg.hideOnMobile) return null;
          const url = bitUrls[cfg.bitIndex];
          if (!url) return null;
          const sizeMultiplier = isMobile ? 1.3 : 1;
          return (
            <img
              key={i}
              ref={(el) => {
                bitRefs.current[i] = el;
              }}
              src={url}
              alt=""
              className="hero-bit"
              style={{
                left: `${cfg.xFrac * 100}%`,
                top: `${cfg.yFrac * 100}%`,
                width: `calc(${cfg.baseU * sizeMultiplier} * var(--u))`,
                height: `calc(${cfg.baseU * sizeMultiplier} * var(--u))`,
                transform: `translate(-50%, -50%) rotate(${cfg.rot}deg)`,
                objectFit: 'contain',
              }}
            />
          );
        })}
      </div>

      <div
        ref={arcHitRef}
        className={`arc-hit ${overPack ? 'over-pack' : ''}`}
        aria-label="Kaffeesorten-Karussell – ziehen oder klicken"
      />

      <div ref={stackRef} className="hero-cta-stack">
        <button
          id="play"
          type="button"
          className={entered ? 'entered' : ''}
          aria-label="Nächste Sorte"
          onClick={onNext}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14" />
            <path d="m13 6 6 6-6 6" />
          </svg>
        </button>

        <h1
          id="title"
          ref={titleRef}
          className="disp"
          aria-live="polite"
          style={{
            fontSize: titleFontSize,
            ...(titleLineHeight ? { lineHeight: titleLineHeight } : {}),
          }}
        >
          {words.map((word, wIdx) => (
            <span key={`${wIdx}-${word}`}>
              <span className="title-word">
                {Array.from(word).map((ch, cIdx) => (
                  <span key={cIdx} className="title-char">
                    {ch}
                  </span>
                ))}
              </span>
              {wIdx < words.length - 1 ? ' ' : ''}
            </span>
          ))}
        </h1>
      </div>

      <div id="count" ref={counterRef} className={`disp ${entered ? 'entered' : ''}`} aria-hidden="true">
        {displayedCounter}
      </div>

      <button
        id="auto"
        type="button"
        className={entered ? 'entered' : ''}
        aria-pressed={autoplay}
        onClick={onToggleAutoplay}
      >
        <span className="auto-ring">
          {autoplay ? (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
              <rect x="2" y="1.5" width="2" height="7" rx="1" />
              <rect x="6" y="1.5" width="2" height="7" rx="1" />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
              <path d="M2.5 1.7a.5.5 0 0 1 .76-.43l5.3 3.3a.5.5 0 0 1 0 .86l-5.3 3.3a.5.5 0 0 1-.76-.43V1.7z" />
            </svg>
          )}
        </span>
        <span className="auto-label">Autoplay</span>
      </button>
    </section>
  );
}
