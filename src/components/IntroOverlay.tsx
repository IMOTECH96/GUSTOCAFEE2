import { useEffect, useRef, useState } from 'react';
import { BLENDS, INITIAL_BLEND_INDEX } from '../data/blends';

interface IntroOverlayProps {
  bitUrls: string[];
  reducedMotion: boolean;
  onEnterHero: () => void;
  introVideoUrl?: string;
}

interface BurstParticle {
  bitIdx: number;
  angle: number;
  speed: number;
  rot: number;
  rotSpeed: number;
  delay: number;
  scale: number;
}

export function IntroOverlay({
  bitUrls,
  reducedMotion,
  onEnterHero,
  introVideoUrl,
}: IntroOverlayProps) {
  const [phase, setPhase] = useState<'burst' | 'stamp' | 'done'>('burst');
  const [videoReady, setVideoReady] = useState(false);
  const [videoErrored, setVideoErrored] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const enteredRef = useRef(false);

  const finishToHero = () => {
    if (enteredRef.current) return;
    enteredRef.current = true;
    setPhase('done');
    onEnterHero();
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (reducedMotion || params.get('autostart') === '1') {
      finishToHero();
      return;
    }

    const stampTimer = window.setTimeout(() => {
      setPhase((p) => (p === 'burst' ? 'stamp' : p));
    }, 3600);

    const enterTimer = window.setTimeout(() => {
      finishToHero();
    }, 4350);

    const failsafeTimer = window.setTimeout(() => {
      finishToHero();
    }, 8500);

    return () => {
      window.clearTimeout(stampTimer);
      window.clearTimeout(enterTimer);
      window.clearTimeout(failsafeTimer);
    };
  }, [reducedMotion]);

  // Progressive MP4 video playback when URL is supplied
  useEffect(() => {
    if (!introVideoUrl || videoErrored || !videoRef.current) return;
    const vid = videoRef.current;
    const startVid = () => {
      try {
        vid.currentTime = 0.55;
        vid
          .play()
          .then(() => setVideoReady(true))
          .catch(() => setVideoReady(false));
      } catch {
        setVideoReady(false);
      }
    };
    if (vid.readyState >= 3) startVid();
    else vid.addEventListener('canplay', startVid, { once: true });

    const onError = () => {
      setVideoErrored(true);
      setVideoReady(false);
    };
    vid.addEventListener('error', onError);
    return () => {
      vid.removeEventListener('canplay', startVid);
      vid.removeEventListener('error', onError);
    };
  }, [introVideoUrl, videoErrored]);

  // Procedural Canvas burst animation stays active whenever MP4 is not ready or omitted
  useEffect(() => {
    if (phase !== 'burst' || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const images: HTMLImageElement[] = bitUrls.map((url) => {
      const img = new Image();
      img.src = url;
      return img;
    });

    const particles: BurstParticle[] = Array.from({ length: 24 }, (_, i) => ({
      bitIdx: i % 5,
      angle: (i / 24) * Math.PI * 2 + (i % 3) * 0.25,
      speed: 0.75 + ((i * 37) % 10) * 0.08,
      rot: (i * 45) % 360,
      rotSpeed: ((i % 2 === 0 ? 1 : -1) * (90 + (i % 5) * 35)),
      delay: (i % 6) * 0.08,
      scale: 0.7 + (i % 4) * 0.25,
    }));

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.hypot(w, h) * 0.62;

      ctx.fillStyle = BLENDS[INITIAL_BLEND_INDEX].color;
      ctx.fillRect(0, 0, w, h);

      // Soft warm radial light behind burst
      const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxR * 0.7);
      glow.addColorStop(0, 'rgba(255,255,255,0.28)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      for (const p of particles) {
        const localT = Math.max(0, t - p.delay);
        const progress = Math.min(1.4, localT * 0.42 * p.speed);
        if (progress <= 0) continue;

        const r = Math.pow(progress, 1.35) * maxR;
        const x = cx + Math.cos(p.angle) * r;
        const y = cy + Math.sin(p.angle) * r * 0.82;
        const sz = (0.09 * Math.min(w, h) + progress * 150) * p.scale;
        const alpha = Math.min(1, progress * 3.5) * Math.max(0, 1 - Math.max(0, progress - 0.9) * 2);

        const img = images[p.bitIdx];
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(((p.rot + p.rotSpeed * localT) * Math.PI) / 180);
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        } else {
          // Roasted coffee bean fallback shape while decoding
          ctx.fillStyle = '#3b2416';
          ctx.beginPath();
          ctx.ellipse(0, 0, sz * 0.28, sz * 0.19, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (t < 4.0) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [bitUrls, phase, reducedMotion]);

  if (phase === 'done') return null;

  return (
    <div
      id="intro"
      className={phase === 'stamp' ? 'cream' : ''}
      role="dialog"
      aria-label="Gusto Caffè Intro"
    >
      {phase === 'burst' && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        />
      )}

      {introVideoUrl && !videoErrored && (
        <video
          ref={videoRef}
          src={introVideoUrl}
          muted
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
          style={{ opacity: phase === 'burst' && videoReady ? 1 : 0 }}
        />
      )}

      {phase === 'stamp' && (
        <div className="intro-stamp">
          <div
            className="flex items-center justify-center rounded-full"
            style={{
              width: 'calc(120 * var(--u))',
              height: 'calc(120 * var(--u))',
              minWidth: 74,
              minHeight: 74,
              background: 'var(--ink)',
              color: 'var(--cream)',
            }}
          >
            <CoffeeCrestIcon size="56%" />
          </div>
          <span
            style={{
              fontFamily: '"Inter", sans-serif',
              fontWeight: 800,
              fontSize: 'calc(72 * var(--u))',
              letterSpacing: '0.06em',
              color: 'var(--ink)',
              lineHeight: 1,
            }}
          >
            GUSTO CAFFÈ
          </span>
        </div>
      )}

      <button type="button" className="skip-pill" onClick={finishToHero}>
        Intro überspringen
      </button>
    </div>
  );
}

export function CoffeeCrestIcon({ size = 20 }: { size?: number | string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="currentColor"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <path d="M18 8.2c-1.8 1.5-1.2 3.1-.1 4.1.9.8 1.2 1.7.1 2.7 1.9-1 2.2-2.6 1.1-3.8-.9-.9-1.4-1.8-1.1-3z" />
      <path d="M10.5 16.5h13.5v4.8c0 3.7-2.9 6.7-6.7 6.7h-.1c-3.7 0-6.7-3-6.7-6.7v-4.8zm13.5 1.4h1.7c1.6 0 2.8 1.2 2.8 2.8s-1.2 2.8-2.8 2.8H24v-1.7h1.6c.7 0 1.2-.5 1.2-1.1 0-.7-.5-1.2-1.2-1.2H24v-1.6z" />
      <rect x="9.5" y="29" width="15.5" height="2" rx="1" />
    </svg>
  );
}
