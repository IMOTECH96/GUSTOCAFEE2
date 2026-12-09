import { useEffect, useRef, useState } from 'react';
import { Coffee, Flame, Heart, Sparkles } from 'lucide-react';
import { BLENDS } from '../data/blends';
import { computeStormPiece, createStormSeeds } from '../lib/math';

interface InsideSectionProps {
  insideRef: React.RefObject<HTMLElement | null>;
  inBarRef: React.RefObject<HTMLDivElement | null>;
  inDarkRef: React.RefObject<HTMLDivElement | null>;
  inFrontRef: React.RefObject<HTMLDivElement | null>;
  inFrontContentRef: React.RefObject<HTMLDivElement | null>;
  stormRefs: React.MutableRefObject<Array<HTMLImageElement | null>>;
  backFrameRef: React.RefObject<HTMLDivElement | null>;
  frontFrameRef: React.RefObject<HTMLDivElement | null>;
  step: number;
  activeIndex: number;
  reducedMotion: boolean;
  bitUrls: string[];
  onSelectStep: (stepIndex: number) => void;
}

const STEP_COPY: Array<{
  lines: string[];
  caption: string[];
  label: string;
}> = [
  {
    lines: ['ECHTE BOHNE,', 'ZUERST'],
    caption: ['Sonnengereifte Arabica,', 'kräftige Robusta. Rein & pur.'],
    label: 'Schritt 1: Rohbohnen',
  },
  {
    lines: ['LANGSAM GERÖSTET,', 'VOLLES AROMA'],
    caption: ['Schonende Trommelröstung.', 'Keine Kompromisse.'],
    label: 'Schritt 2: Röstprofil',
  },
  {
    lines: ['FRISCH', 'VERSIEGELT'],
    caption: ['Morgens geröstet.', 'Mittags aromaversiegelt.'],
    label: 'Schritt 3: Frischeverschluss',
  },
  {
    lines: [], // Filled dynamically from active blend name
    caption: ['Italienische Tradition.', 'Meisterhaft abgestimmt.'],
    label: 'Schritt 4: Deine Sorte',
  },
];

export function InsideSection({
  insideRef,
  inBarRef,
  inDarkRef,
  inFrontRef,
  inFrontContentRef,
  stormRefs,
  backFrameRef,
  frontFrameRef,
  step,
  activeIndex,
  reducedMotion,
  bitUrls,
  onSelectStep,
}: InsideSectionProps) {
  const [displayedStep, setDisplayedStep] = useState(step);
  const [displayedBlendName, setDisplayedBlendName] = useState(BLENDS[activeIndex].name);
  const headRef = useRef<HTMLHeadingElement | null>(null);
  const numRef = useRef<HTMLDivElement | null>(null);
  const capRef = useRef<HTMLDivElement | null>(null);
  const prevStepRef = useRef(step);
  const prevNameRef = useRef(BLENDS[activeIndex].name);

  const activeBlend = BLENDS[activeIndex];
  const stormSeeds = createStormSeeds(activeBlend.bitIndex, 20);

  // Animate headline, number, and caption crossfade on step change (or recipe change on step 4)
  useEffect(() => {
    const stepChanged = prevStepRef.current !== step;
    const nameChangedOnStep4 =
      step === 3 && prevNameRef.current !== activeBlend.name;

    prevStepRef.current = step;
    prevNameRef.current = activeBlend.name;

    if (!stepChanged && !nameChangedOnStep4) return;

    if (reducedMotion) {
      setDisplayedStep(step);
      setDisplayedBlendName(activeBlend.name);
      return;
    }

    const targets = stepChanged
      ? [headRef.current, numRef.current, capRef.current]
      : [headRef.current];

    targets.forEach((el) => {
      el?.animate(
        [
          { translate: '0 0px', opacity: 1 },
          { translate: '0 -10px', opacity: 0 },
        ],
        { duration: 240, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' }
      );
    });

    const delayMs = stepChanged ? 270 : 120;
    const t = window.setTimeout(() => {
      setDisplayedStep(step);
      setDisplayedBlendName(activeBlend.name);
      targets.forEach((el) => {
        el?.animate(
          [
            { translate: '0 14px', opacity: 0 },
            { translate: '0 0px', opacity: 1 },
          ],
          { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
      });
    }, delayMs);

    return () => window.clearTimeout(t);
  }, [step, activeBlend.name, reducedMotion]);

  const currentLines =
    displayedStep === 3
      ? displayedBlendName.split(' ')
      : STEP_COPY[displayedStep]?.lines ?? STEP_COPY[0].lines;

  const hasLongWord =
    displayedStep === 3 && currentLines.some((word) => word.length > 9);

  const currentCaption =
    STEP_COPY[displayedStep]?.caption ?? STEP_COPY[0].caption;

  const stepNumStr = String(displayedStep + 1).padStart(2, '0');

  return (
    <>
      <section
        id="inside"
        ref={insideRef}
        data-testid="inside-section"
        data-step={step}
      >
        <div className="pin">
          <div ref={inDarkRef} className="in-dark" aria-hidden="true" />
          <div ref={backFrameRef} className="scaled-frame">
            <div ref={numRef} className="in-num disp" aria-hidden="true">
              {stepNumStr}
            </div>
            <div ref={inBarRef} id="inBar" aria-hidden="true" />
          </div>
        </div>
      </section>

      <div id="inFront" ref={inFrontRef}>
        <div
          ref={inFrontContentRef}
          style={{ position: 'absolute', inset: 0 }}
        >
          <div ref={frontFrameRef} className="scaled-frame">
            <h2
              ref={headRef}
              className="in-head disp"
              style={hasLongWord ? { fontSize: '0.72em' } : undefined}
            >
              {currentLines.map((line, i) => (
                <span key={i} className="block">
                  {line}
                </span>
              ))}
            </h2>

            <div className="in-icons" role="group" aria-label="Röstung-Schritte">
              {STEP_COPY.map((item, idx) => {
                const isActive = step === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`in-icon-btn ${isActive ? 'active' : ''}`}
                    aria-label={item.label}
                    aria-pressed={isActive}
                    onClick={() => onSelectStep(idx)}
                  >
                    {idx === 0 && <Coffee size={24} strokeWidth={1.7} />}
                    {idx === 1 && <Flame size={24} strokeWidth={1.7} />}
                    {idx === 2 && <Heart size={24} strokeWidth={1.7} />}
                    {idx === 3 && <Sparkles size={24} strokeWidth={1.7} />}
                  </button>
                );
              })}
            </div>

            <div ref={capRef} className="in-cap">
              {currentCaption.map((line, i) => (
                <span key={i} className="block">
                  {line}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="storm-layer" aria-hidden="true">
          {stormSeeds.map((seed, i) => {
            const url = bitUrls[seed.bitIndex];
            if (!url) return null;
            // Initial off-screen hidden state; frame loop positions them smoothly via transform/opacity
            const init = computeStormPiece(seed, 0, 1440, 900);
            return (
              <img
                key={i}
                ref={(el) => {
                  stormRefs.current[i] = el;
                }}
                src={url}
                alt=""
                className="storm-piece"
                style={{
                  width: `${init.sizePx}px`,
                  height: `${init.sizePx}px`,
                  objectFit: 'contain',
                  opacity: 0,
                }}
              />
            );
          })}
        </div>
      </div>
    </>
  );
}
