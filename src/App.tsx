import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BLENDS, HERO_VIDEO_URL, INGREDIENTS_SHEET_URL, INITIAL_BLEND_INDEX } from './data/blends';
import { CATALOG_PRODUCTS, CatalogProduct } from './data/catalog';
import { loadProcessedAssets, ProcessedAssets } from './lib/assetProcessor';
import { ThreePackStage } from './lib/threeStage';
import {
  PackState,
  clamp,
  computeArcPackState,
  computePinY,
  computeSection2Progress,
  computeTravellerState,
  entranceEase,
  glideEase,
  lerp,
  sineEaseInOut,
} from './lib/math';
import {
  CartItem,
  computeCartSummary,
  createBundleCartItem,
  createCatalogCartItem,
} from './lib/commerce';
import { flyPacksToCart } from './lib/flyToCart';
import { IntroOverlay } from './components/IntroOverlay';
import { NavBar, NavSectionId } from './components/NavBar';
import { HeroSection } from './components/HeroSection';
import { InsideSection } from './components/InsideSection';
import { ShopSection } from './components/ShopSection';
import { RangeSection } from './components/RangeSection';
import { CartDrawer } from './components/CartDrawer';
import { StoreModal } from './components/StoreModal';
import { CatalogModal } from './components/CatalogModal';

const STEP_FLIP_ANGLES = [0, 180, 360, 720];

export default function App() {
  const [assets, setAssets] = useState<ProcessedAssets | null>(null);
  const [entered, setEntered] = useState(false);
  const [activeIndex, setActiveIndex] = useState(INITIAL_BLEND_INDEX);
  const [swapMeta, setSwapMeta] = useState<{ dir: 1 | -1; version: number }>({
    dir: 1,
    version: 0,
  });
  const [insideStep, setInsideStep] = useState(0);
  const [navSection, setNavSection] = useState<NavSectionId>('flavors');
  const [navTone, setNavTone] = useState<'default' | 'light' | 'dark'>('default');
  const [overPack, setOverPack] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [basketBumpKey, setBasketBumpKey] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );
  const [autoplay, setAutoplay] = useState(!reducedMotion);

  // DOM & WebGL Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<ThreePackStage | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const revealRef = useRef<HTMLDivElement | null>(null);
  const arcHitRef = useRef<HTMLDivElement | null>(null);
  const insideRef = useRef<HTMLElement | null>(null);
  const inBarRef = useRef<HTMLDivElement | null>(null);
  const inDarkRef = useRef<HTMLDivElement | null>(null);
  const inFrontRef = useRef<HTMLDivElement | null>(null);
  const inFrontContentRef = useRef<HTMLDivElement | null>(null);
  const stormRefs = useRef<Array<HTMLImageElement | null>>([]);
  const backFrameRef = useRef<HTMLDivElement | null>(null);
  const frontFrameRef = useRef<HTMLDivElement | null>(null);
  const shopRef = useRef<HTMLElement | null>(null);
  const cardsStripRef = useRef<HTMLDivElement | null>(null);
  const pkRefs = useRef<Array<HTMLImageElement | null>>([]);
  const rangeRef = useRef<HTMLElement | null>(null);
  const basketRef = useRef<HTMLButtonElement | null>(null);

  // Mutable animation state (never triggers 60Hz React re-renders)
  const animRef = useRef({
    entered: false,
    pos: -2.6,
    target: INITIAL_BLEND_INDEX,
    slide: null as null | {
      from: number;
      to: number;
      start: number;
      dur: number;
      dir: 1 | -1;
      swapped: boolean;
      entrance?: boolean;
    },
    reveal: null as null | {
      color: string;
      start: number;
      dur: number;
    },
    flip: {
      currentAngle: 0,
      fromAngle: 0,
      toAngle: 0,
      start: 0,
      dur: 0,
      active: false,
      lastStep: 0,
    },
    poke: {
      active: false,
      start: 0,
    },
    cardHover: {
      idx: null as number | null,
      tx: 0,
      ty: 0,
    },
    lastInteraction: performance.now(),
    dragging: false,
    mobileCardsCentered: false,
    activeIndex: INITIAL_BLEND_INDEX,
    autoplay: !reducedMotion,
    reducedMotion,
    cartOpen: false,
    storeOpen: false,
    catalogOpen: false,
  });

  useEffect(() => {
    animRef.current.autoplay = autoplay;
  }, [autoplay]);

  useEffect(() => {
    animRef.current.cartOpen = cartOpen;
    animRef.current.storeOpen = storeOpen;
    animRef.current.catalogOpen = catalogOpen;
  }, [cartOpen, storeOpen, catalogOpen]);

  // Body scroll lock during intro
  useEffect(() => {
    document.body.classList.toggle('locked', !entered);
    return () => document.body.classList.remove('locked');
  }, [entered]);

  // Load & process pouch + ingredient images
  useEffect(() => {
    let alive = true;
    loadProcessedAssets(BLENDS, INGREDIENTS_SHEET_URL)
      .then((res) => {
        if (!alive) return;
        setAssets(res);
        stageRef.current?.setAssets(res);
      })
      .catch((err) => {
        console.error('Asset processing error:', err);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Commit blend color & notify UI
  const commitRecipeChange = useCallback(
    (newTarget: number, dir: 1 | -1, immediate = false) => {
      const n = BLENDS.length;
      const idx = ((Math.round(newTarget) % n) + n) % n;
      const blend = BLENDS[idx];
      if (animRef.current.activeIndex === idx && !immediate) return;

      animRef.current.activeIndex = idx;
      setActiveIndex(idx);
      setSwapMeta((prev) => ({ dir, version: prev.version + 1 }));

      if (immediate || animRef.current.reducedMotion) {
        document.documentElement.style.setProperty('--flav', blend.color);
        if (revealRef.current) {
          revealRef.current.style.setProperty('--rv', 'transparent');
          revealRef.current.style.maskImage = '';
          revealRef.current.style.webkitMaskImage = '';
        }
        animRef.current.reveal = null;
        return;
      }

      // Finish any in-flight reveal immediately before starting the next
      if (animRef.current.reveal) {
        document.documentElement.style.setProperty('--flav', animRef.current.reveal.color);
      }
      animRef.current.reveal = {
        color: blend.color,
        start: performance.now(),
        dur: 420,
      };
      if (revealRef.current) {
        revealRef.current.style.setProperty('--rv', blend.color);
      }
    },
    []
  );

  // Slide arc to integer target slot
  const goToSlot = useCallback(
    (newTarget: number, customDur?: number) => {
      const a = animRef.current;
      a.lastInteraction = performance.now();
      const rounded = Math.round(newTarget);
      const dist = Math.abs(rounded - a.pos);
      const dir: 1 | -1 = rounded >= a.pos ? 1 : -1;
      a.target = rounded;

      if (a.reducedMotion) {
        a.pos = rounded;
        a.slide = null;
        commitRecipeChange(rounded, dir, true);
        return;
      }

      const extraSlots = Math.max(0, Math.round(dist) - 1);
      const dur = customDur ?? 650 + extraSlots * 160;
      a.slide = {
        from: a.pos,
        to: rounded,
        start: performance.now(),
        dur,
        dir,
        swapped: false,
      };
    },
    [commitRecipeChange]
  );

  // Intro finished -> hero sweep-in
  const handleEnterHero = useCallback(() => {
    const a = animRef.current;
    if (a.entered) return;
    a.entered = true;
    a.lastInteraction = performance.now();
    document.documentElement.style.setProperty(
      '--flav',
      BLENDS[INITIAL_BLEND_INDEX].color
    );
    setEntered(true);

    if (a.reducedMotion) {
      a.pos = INITIAL_BLEND_INDEX;
      a.target = INITIAL_BLEND_INDEX;
      a.slide = null;
    } else {
      a.pos = -2.6;
      a.target = INITIAL_BLEND_INDEX;
      a.slide = {
        from: -2.6,
        to: INITIAL_BLEND_INDEX,
        start: performance.now(),
        dur: 1700,
        dir: 1,
        swapped: true,
        entrance: true,
      };
    }
  }, []);

  // Initialize Three.js WebGL Stage & Main Frame Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = new ThreePackStage(canvas);
    stageRef.current = stage;
    if (stage.isSoftwareGl) {
      document.body.classList.add('sw-gl');
    }
    if (assets) {
      stage.setAssets(assets);
    }

    const onResize = () => {
      stage.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    let frameHandle = 0;
    let disposed = false;

    const frame = () => {
      if (disposed) return;
      const now = performance.now();
      const a = animRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const mobile = vw < 820;

      // 1. Autoplay check (every 3200ms while hero >= 60% visible & tab visible)
      if (
        a.entered &&
        a.autoplay &&
        !a.dragging &&
        !a.slide &&
        !a.reducedMotion &&
        !a.cartOpen &&
        !a.storeOpen &&
        !a.catalogOpen &&
        document.visibilityState === 'visible' &&
        now - a.lastInteraction >= 3200
      ) {
        const heroRect = heroRef.current?.getBoundingClientRect();
        if (heroRect && heroRect.bottom >= vh * 0.6) {
          goToSlot(a.target + 1);
        }
      }

      // 2. Hero slide tween
      if (a.slide) {
        const rawT = clamp((now - a.slide.start) / a.slide.dur, 0, 1);
        const eased = a.slide.entrance ? entranceEase(rawT) : glideEase(rawT);
        a.pos = lerp(a.slide.from, a.slide.to, eased);
        if (!a.slide.swapped && rawT >= 0.12) {
          a.slide.swapped = true;
          commitRecipeChange(a.slide.to, a.slide.dir, false);
        }
        if (rawT >= 1) {
          a.pos = a.slide.to;
          if (!a.slide.swapped) {
            commitRecipeChange(a.slide.to, a.slide.dir, false);
          }
          a.slide = null;
        }
      }

      // 3. Feathered color circle reveal
      const heroHeight = heroRef.current?.offsetHeight || vh;
      const uHero = mobile
        ? Math.min(vw / 560, heroHeight / 980)
        : Math.min(vw / 1440, vh / 900);
      const cx = vw / 2;
      const cy = mobile ? heroHeight * 0.4 : heroHeight / 2 - 78 * uHero;
      const spreadX = mobile ? 1.02 : 1;

      if (a.reveal && revealRef.current) {
        const t = clamp((now - a.reveal.start) / a.reveal.dur, 0, 1);
        const maxDist = Math.max(
          Math.hypot(cx, cy),
          Math.hypot(vw - cx, cy),
          Math.hypot(cx, heroHeight - cy),
          Math.hypot(vw - cx, heroHeight - cy)
        );
        const R = 1.45 * maxDist;
        const r = R * glideEase(t);
        const f = Math.max(60, 0.35 * r);
        const mask = `radial-gradient(circle at ${cx}px ${cy}px, #000 ${Math.max(
          0,
          r - f
        )}px, transparent ${r}px)`;
        revealRef.current.style.maskImage = mask;
        revealRef.current.style.webkitMaskImage = mask;

        if (t >= 1) {
          document.documentElement.style.setProperty('--flav', a.reveal.color);
          revealRef.current.style.setProperty('--rv', 'transparent');
          revealRef.current.style.maskImage = '';
          revealRef.current.style.webkitMaskImage = '';
          a.reveal = null;
        }
      }

      // 4. Section 2 scaled frames, pin position, steps & storm
      const insideEl = insideRef.current;
      const shopEl = shopRef.current;
      const rangeEl = rangeRef.current;
      let step = 0;
      let q = 0;
      let insideTop = vh * 2;
      let shopTop = vh * 4;

      if (insideEl) {
        const inRect = insideEl.getBoundingClientRect();
        insideTop = inRect.top;
        const prog = computeSection2Progress(inRect.top, inRect.height, vh);
        step = prog.step;
        q = prog.q;

        if (a.flip.lastStep !== step) {
          a.flip.lastStep = step;
          setInsideStep(step);
          const toAngle = STEP_FLIP_ANGLES[step] ?? 0;
          if (a.reducedMotion) {
            a.flip.currentAngle = toAngle;
            a.flip.active = false;
          } else {
            const halfTurns = clamp(
              Math.abs(toAngle - a.flip.currentAngle) / 180,
              0.4,
              2
            );
            a.flip.fromAngle = a.flip.currentAngle;
            a.flip.toAngle = toAngle;
            a.flip.start = now;
            a.flip.dur = 720 * halfTurns;
            a.flip.active = true;
          }
        }

        if (a.flip.active) {
          const ft = clamp((now - a.flip.start) / Math.max(1, a.flip.dur), 0, 1);
          a.flip.currentAngle = lerp(
            a.flip.fromAngle,
            a.flip.toAngle,
            sineEaseInOut(ft)
          );
          if (ft >= 1) a.flip.active = false;
        }

        // Fixed #inFront sync with sticky behavior
        if (inFrontRef.current) {
          const intersects = inRect.bottom > 0 && inRect.top < vh;
          inFrontRef.current.style.visibility = intersects ? 'visible' : 'hidden';
          if (intersects) {
            const pinY = computePinY(inRect.top, inRect.bottom, vh);
            inFrontRef.current.style.transform = `translate3d(0, ${pinY}px, 0)`;
          }
        }

        const scaleK = mobile
          ? Math.min(vw / 390, vh / 780)
          : Math.min(vw / 1440, vh / 900);
        const frameTransform = `translate(-50%, -50%) scale(${scaleK})`;
        if (backFrameRef.current) backFrameRef.current.style.transform = frameTransform;
        if (frontFrameRef.current) frontFrameRef.current.style.transform = frameTransform;

        if (inDarkRef.current) {
          inDarkRef.current.style.opacity = String(clamp(3.5 * q, 0, 1) * 0.42);
        }
        if (inFrontContentRef.current) {
          inFrontContentRef.current.style.opacity = String(1 - clamp(4 * q, 0, 1));
        }

        // 20-piece storm wave
        const activeBit = BLENDS[a.activeIndex].bitIndex;
        const seeds = stormRefs.current;
        if (seeds.length > 0) {
          // Deterministic seed generator matching InsideSection
          let s = 1337 + activeBit * 97;
          const rand = () => {
            s = (s * 1664525 + 1013904223) >>> 0;
            return s / 4294967296;
          };
          const R = 0.55 * Math.hypot(vw, vh);
          const baseSize = 0.085 * Math.min(vw, vh);

          for (let i = 0; i < 20; i++) {
            const angle = (i / 20) * Math.PI * 2 + (rand() - 0.5) * 0.45;
            const phase = i / 20 + rand() * 0.03;
            const spinDeg = (rand() > 0.5 ? 1 : -1) * (240 + rand() * 120);
            const sizeFactor = 0.7 + rand() * 0.7;
            rand(); // consume bit decision

            const el = stormRefs.current[i];
            if (!el) continue;
            if (a.reducedMotion || q <= 0 || q >= 1) {
              el.style.opacity = '0';
              continue;
            }
            const sp = clamp((q - 0.45 * phase) / 0.55, 0, 1);
            if (sp <= 0 || sp >= 1) {
              el.style.opacity = '0';
              continue;
            }
            const rad = (0.06 + Math.pow(sp, 1.5) * 0.95) * R;
            const px = vw / 2 + Math.cos(angle) * rad;
            const py = vh / 2 + Math.sin(angle) * rad * 0.8;
            const sc = (0.2 + 1.7 * sp) * sizeFactor;
            const rot = spinDeg * sp;
            const op =
              Math.sin(Math.PI * sp) *
              clamp(5 * q, 0, 1) *
              clamp(6 * (1 - q), 0, 1);
            el.style.width = `${baseSize}px`;
            el.style.height = `${baseSize}px`;
            el.style.opacity = op.toFixed(3);
            el.style.transform = `translate3d(${px - baseSize / 2}px, ${
              py - baseSize / 2
            }px, 0) scale(${sc.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
          }
        }
      }

      if (shopEl) {
        shopTop = shopEl.getBoundingClientRect().top;
      }

      // 5. Nav active section & polarity tracking
      const thresholdY = vh * 0.35;
      let nextSection: NavSectionId = 'flavors';
      const insideRectTop = insideEl?.getBoundingClientRect().top ?? vh;
      const shopRectTop = shopEl?.getBoundingClientRect().top ?? vh * 2;
      const rangeRectTop = rangeEl?.getBoundingClientRect().top ?? vh * 3;
      if (insideRectTop <= thresholdY) nextSection = 'inside';
      if (shopRectTop <= thresholdY) nextSection = 'shop';
      if (rangeRectTop <= thresholdY) nextSection = 'range';

      const nextTone: 'default' | 'light' | 'dark' =
        rangeRectTop <= 60 ? 'dark' : shopRectTop <= 60 ? 'light' : 'default';

      setNavSection((prev) => (prev === nextSection ? prev : nextSection));
      setNavTone((prev) => (prev === nextTone ? prev : nextTone));

      // 6. Compute Anchor A (Hero), B (Inside), C (Shop Card) for traveller pack jT
      const jT = Math.round(a.target);
      const stateA = computeArcPackState(
        jT - a.pos,
        cx,
        cy,
        uHero,
        spreadX,
        now,
        jT,
        a.reducedMotion
      );

      let stateB: PackState = { ...stateA };
      if (inBarRef.current) {
        const br = inBarRef.current.getBoundingClientRect();
        const bobY = a.reducedMotion ? 0 : Math.sin((now / 2600) * Math.PI * 2) * 6;
        const stormRot = a.reducedMotion ? 0 : 720 * q;
        stateB = {
          x: br.left + br.width / 2,
          y: br.top + br.height / 2 + bobY,
          h: br.height,
          rz: 14,
          ry: a.flip.currentAngle + stormRot,
          rx: 0,
          z: 0,
          op: 1,
          sx: 1,
          sy: 1,
          shadow: 1,
        };
      }

      let stateC: PackState = { ...stateB };
      const livePk = pkRefs.current[a.activeIndex];
      if (livePk) {
        const pr = livePk.getBoundingClientRect();
        const nearestTurn = Math.round(stateB.ry / 360) * 360;
        const tiltOnLive = a.cardHover.idx === a.activeIndex;
        const tx = tiltOnLive ? a.cardHover.tx : 0;
        const ty = tiltOnLive ? a.cardHover.ty : 0;

        let sx = 1;
        let sy = 1;
        if (a.poke.active) {
          const pt = clamp((now - a.poke.start) / 500, 0, 1);
          if (pt < 0.3) {
            const k = pt / 0.3;
            sx = lerp(1, 1.06, k);
            sy = lerp(1, 0.93, k);
          } else if (pt < 0.6) {
            const k = (pt - 0.3) / 0.3;
            sx = lerp(1.06, 0.97, k);
            sy = lerp(0.93, 1.04, k);
          } else {
            const k = (pt - 0.6) / 0.4;
            sx = lerp(0.97, 1, k);
            sy = lerp(1.04, 1, k);
          }
          if (pt >= 1) a.poke.active = false;
        }

        stateC = {
          x: pr.left + pr.width / 2,
          y: pr.top + pr.height / 2,
          h: pr.height,
          rz: 0,
          ry: nearestTurn + tx * 14,
          rx: -ty * 14,
          z: 30,
          op: 1,
          sx,
          sy,
          shadow: 0.7,
        };
      }

      const { state: travellerState, p1, p3 } = computeTravellerState(
        stateA,
        stateB,
        stateC,
        insideTop,
        shopTop,
        vh
      );

      // Center active card in mobile horizontal shop strip when entering Shop
      if (mobile && p3 > 0 && !a.mobileCardsCentered && cardsStripRef.current && livePk) {
        a.mobileCardsCentered = true;
        const cardEl = livePk.closest('.card') as HTMLElement | null;
        cardEl?.scrollIntoView({
          behavior: a.reducedMotion ? 'auto' : 'smooth',
          inline: 'center',
          block: 'nearest',
        });
      }

      // 7. Compute 11 pool packs around floor(pos), skipping jT
      const baseJ = Math.floor(a.pos);
      const otherHeroFade = 1 - clamp(1.6 * p1, 0, 1);
      const nBlends = BLENDS.length;
      const poolStates: Array<{
        recipeIndex: number;
        deltaK: number;
        state: PackState;
      }> = [];

      for (let j = baseJ - 5; j <= baseJ + 5; j++) {
        if (j === jT) continue;
        const deltaK = j - a.pos;
        const st = computeArcPackState(
          deltaK,
          cx,
          cy,
          uHero,
          spreadX,
          now,
          j,
          a.reducedMotion
        );
        st.op *= otherHeroFade;
        const recipeIndex = ((j % nBlends) + nBlends) % nBlends;
        poolStates.push({
          recipeIndex,
          deltaK: j - jT,
          state: st,
        });
      }

      stage.updateFrame(poolStates, a.activeIndex, travellerState);

      if (stage.isSoftwareGl) {
        frameHandle = stage.afterDraw(frame);
      } else {
        frameHandle = requestAnimationFrame(frame);
      }
    };

    if (stage.isSoftwareGl) {
      frameHandle = stage.afterDraw(frame);
    } else {
      frameHandle = requestAnimationFrame(frame);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameHandle);
      clearTimeout(frameHandle);
      window.removeEventListener('resize', onResize);
      stage.dispose();
      stageRef.current = null;
    };
  }, [assets, commitRecipeChange, goToSlot]);

  // Smooth desktop mousewheel scroll & keyboard navigation
  useEffect(() => {
    const a = animRef.current;
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    let targetY = window.scrollY;
    let currentY = window.scrollY;
    let gliding = false;
    let lastT = performance.now();
    let glideRaf = 0;

    const glideTick = () => {
      const now = performance.now();
      const dt = Math.min(48, now - lastT);
      lastT = now;
      const diff = targetY - currentY;
      if (Math.abs(diff) <= 0.5) {
        window.scrollTo(0, targetY);
        gliding = false;
        return;
      }
      currentY += diff * (1 - Math.exp(-dt / 120));
      window.scrollTo(0, currentY);
      glideRaf = requestAnimationFrame(glideTick);
    };

    const onWheel = (e: WheelEvent) => {
      if (
        !a.entered ||
        a.reducedMotion ||
        isTouch ||
        a.cartOpen ||
        a.storeOpen ||
        a.catalogOpen ||
        e.ctrlKey ||
        Math.abs(e.deltaX) > Math.abs(e.deltaY)
      ) {
        return;
      }
      e.preventDefault();
      if (!gliding) {
        currentY = window.scrollY;
        targetY = currentY;
        lastT = performance.now();
        gliding = true;
        glideRaf = requestAnimationFrame(glideTick);
      }
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      targetY = clamp(targetY + e.deltaY, 0, maxScroll);
    };

    const handBackToNative = () => {
      if (gliding) {
        cancelAnimationFrame(glideRaf);
        gliding = false;
      }
      currentY = window.scrollY;
      targetY = window.scrollY;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      handBackToNative();
      if (!a.entered || a.cartOpen || a.storeOpen || a.catalogOpen) return;
      const heroRect = heroRef.current?.getBoundingClientRect();
      if (!heroRect || heroRect.bottom < window.innerHeight * 0.5) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToSlot(a.target + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToSlot(a.target - 1);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointerdown', handBackToNative, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(glideRaf);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerdown', handBackToNative);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [goToSlot]);

  // Hero arc pointer drag, flick, tap/click raycasting & hover cursor
  useEffect(() => {
    const hitEl = arcHitRef.current;
    if (!hitEl) return;

    let pointerId: number | null = null;
    let startX = 0;
    let pos0 = 0;
    let lastX = 0;
    let lastT = 0;
    let velocity = 0;
    let didDrag = false;

    const getSlotPx = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const heroHeight = heroRef.current?.offsetHeight || vh;
      const mobile = vw < 820;
      const u = mobile
        ? Math.min(vw / 560, heroHeight / 980)
        : Math.min(vw / 1440, vh / 900);
      const spreadX = mobile ? 1.02 : 1;
      return Math.max(80, 245 * u * spreadX);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || !animRef.current.entered) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      lastX = e.clientX;
      lastT = performance.now();
      pos0 = animRef.current.pos;
      velocity = 0;
      didDrag = false;
      animRef.current.lastInteraction = lastT;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pointerId === null) {
        if (e.pointerType === 'mouse' && stageRef.current && animRef.current.entered) {
          const hit = stageRef.current.pickSlotDelta(e.clientX, e.clientY);
          setOverPack(hit !== null);
        }
        return;
      }
      if (e.pointerId !== pointerId) return;

      const dxTotal = e.clientX - startX;
      if (!didDrag && Math.abs(dxTotal) > 6) {
        didDrag = true;
        animRef.current.slide = null;
        animRef.current.dragging = true;
        document.body.classList.add('dragging');
        try {
          hitEl.setPointerCapture(pointerId);
        } catch {
          // Ignore if capture unsupported
        }
      }

      if (didDrag) {
        const slotPx = getSlotPx();
        const now = performance.now();
        const dt = Math.max(4, now - lastT);
        const stepPos = (lastX - e.clientX) / slotPx;
        const instantVel = stepPos / dt;
        velocity = velocity * 0.6 + instantVel * 0.4;
        lastX = e.clientX;
        lastT = now;

        animRef.current.pos = pos0 - dxTotal / slotPx;
        animRef.current.lastInteraction = now;
      }
    };

    const finishDrag = (e: PointerEvent, isCancel = false) => {
      if (pointerId !== e.pointerId) return;
      const wasDrag = didDrag;
      pointerId = null;
      didDrag = false;
      animRef.current.dragging = false;
      document.body.classList.remove('dragging');
      try {
        if (hitEl.hasPointerCapture(e.pointerId)) {
          hitEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      if (wasDrag) {
        const curPos = animRef.current.pos;
        if (isCancel && Math.abs(curPos - Math.round(curPos)) < 0.02) {
          animRef.current.pos = Math.round(curPos);
          return;
        }
        const flickShift = clamp(velocity * 220, -2, 2);
        const snapTo = Math.round(curPos + flickShift);
        const dur = Math.max(380, 650 * Math.min(1, Math.abs(snapTo - curPos) + 0.35));
        goToSlot(snapTo, dur);
      } else if (!isCancel && stageRef.current) {
        const deltaK = stageRef.current.pickSlotDelta(e.clientX, e.clientY);
        if (deltaK !== null && deltaK !== 0) {
          goToSlot(animRef.current.target + deltaK);
        } else if (deltaK === 0) {
          goToSlot(animRef.current.target + 1);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => finishDrag(e, false);
    const onPointerCancel = (e: PointerEvent) => finishDrag(e, true);

    hitEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      hitEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, [goToSlot]);

  // Scroll helpers
  const navigateToSection = (id: NavSectionId) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const scrollToInsideStep = (stepIdx: number) => {
    const insideEl = insideRef.current;
    if (!insideEl) return;
    const vh = window.innerHeight;
    const totalScroll = insideEl.offsetHeight - vh;
    const targetP = stepIdx * 0.19 + 0.095;
    const top = insideEl.offsetTop + totalScroll * targetP;
    window.scrollTo({
      top,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  // Cart actions
  const addSingleToCart = (blendIdx: number, sourceEl: HTMLElement) => {
    const blend = BLENDS[blendIdx];
    const url = assets?.blends[blendIdx]?.frontUrl ?? blend.imageUrl;

    flyPacksToCart(
      [{ sourceEl, imageUrl: url, delayMs: 0 }],
      basketRef.current,
      reducedMotion,
      () => {
        setBasketBumpKey((k) => k + 1);
      },
      () => {
        setCart((prev) => {
          const existing = prev.find((it) => it.id === `single-${blend.id}`);
          if (existing) {
            return prev.map((it) =>
              it.id === existing.id ? { ...it, qty: it.qty + 1 } : it
            );
          }
          return [
            ...prev,
            {
              id: `single-${blend.id}`,
              type: 'single',
              blendIndices: [blendIdx],
              title: blend.name,
              unitPrice: blend.price,
              qty: 1,
            },
          ];
        });
      }
    );
  };

  const addBundleToCart = (
    blendIndices: number[],
    slotEls: HTMLElement[],
    onFlyComplete: () => void
  ) => {
    const requests = blendIndices.map((bIdx, i) => ({
      sourceEl: slotEls[i] ?? basketRef.current!,
      imageUrl: assets?.blends[bIdx]?.frontUrl ?? BLENDS[bIdx].imageUrl,
      delayMs: i * 120,
    }));

    flyPacksToCart(
      requests,
      basketRef.current,
      reducedMotion,
      () => {
        setBasketBumpKey((k) => k + 1);
      },
      () => {
        const names = blendIndices.map((i) => BLENDS[i].name);
        const newBundle = createBundleCartItem(blendIndices, names);
        setCart((prev) => {
          const existing = prev.find((it) => it.id === newBundle.id);
          if (existing) {
            return prev.map((it) =>
              it.id === existing.id ? { ...it, qty: it.qty + 1 } : it
            );
          }
          return [...prev, newBundle];
        });
        onFlyComplete();
      }
    );
  };

  const addCatalogProductToCart = (product: CatalogProduct) => {
    setCart((prev) => {
      const targetId = `catalog-${product.id}`;
      const existing = prev.find((it) => it.id === targetId);
      if (existing) {
        return prev.map((it) =>
          it.id === targetId ? { ...it, qty: it.qty + 1 } : it
        );
      }
      return [...prev, createCatalogCartItem(product)];
    });
    setBasketBumpKey((k) => k + 1);
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const removeCartItem = (id: string) => {
    setCart((prev) => prev.filter((it) => it.id !== id));
  };

  const pouchUrls = assets ? assets.blends.map((b) => b.frontUrl) : [];
  const bitUrls = assets ? assets.bitUrls : [];
  const cartSummary = computeCartSummary(cart);

  return (
    <>
      <canvas id="gl" ref={canvasRef} data-testid="webgl-canvas" />

      <IntroOverlay
        bitUrls={bitUrls}
        reducedMotion={reducedMotion}
        introVideoUrl={HERO_VIDEO_URL}
        onEnterHero={handleEnterHero}
      />

      <NavBar
        entered={entered}
        activeSection={navSection}
        navTone={navTone}
        cartCount={cartSummary.totalCount}
        basketBumpKey={basketBumpKey}
        basketRef={basketRef}
        onNavigate={navigateToSection}
        onOpenCart={() => setCartOpen(true)}
        onOpenStoreModal={() => setStoreOpen(true)}
      />

      <main>
        <HeroSection
          sectionRef={heroRef}
          revealRef={revealRef}
          arcHitRef={arcHitRef}
          entered={entered}
          activeIndex={activeIndex}
          swapDirection={swapMeta.dir}
          swapVersion={swapMeta.version}
          autoplay={autoplay}
          reducedMotion={reducedMotion}
          overPack={overPack}
          bitUrls={bitUrls}
          onNext={() => goToSlot(animRef.current.target + 1)}
          onToggleAutoplay={() => {
            animRef.current.lastInteraction = performance.now();
            setAutoplay((a) => !a);
          }}
        />

        <InsideSection
          insideRef={insideRef}
          inBarRef={inBarRef}
          inDarkRef={inDarkRef}
          inFrontRef={inFrontRef}
          inFrontContentRef={inFrontContentRef}
          stormRefs={stormRefs}
          backFrameRef={backFrameRef}
          frontFrameRef={frontFrameRef}
          step={insideStep}
          activeIndex={activeIndex}
          reducedMotion={reducedMotion}
          bitUrls={bitUrls}
          onSelectStep={scrollToInsideStep}
        />

        <ShopSection
          sectionRef={shopRef}
          cardsStripRef={cardsStripRef}
          pkRefs={pkRefs}
          activeIndex={activeIndex}
          pouchUrls={pouchUrls}
          reducedMotion={reducedMotion}
          catalogCount={CATALOG_PRODUCTS.length}
          onCardHoverTilt={(idx, tx, ty) => {
            animRef.current.cardHover = { idx, tx, ty };
          }}
          onPokePack={(idx) => {
            if (idx === activeIndex) {
              animRef.current.poke = { active: true, start: performance.now() };
            }
          }}
          onAddSingleToCart={addSingleToCart}
          onOpenCatalog={() => setCatalogOpen(true)}
        />

        <RangeSection
          sectionRef={rangeRef}
          activeIndex={activeIndex}
          pouchUrls={pouchUrls}
          reducedMotion={reducedMotion}
          onBuyBundle={addBundleToCart}
          onOpenStoreModal={() => setStoreOpen(true)}
          onOpenCatalog={() => setCatalogOpen(true)}
        />
      </main>

      <CartDrawer
        open={cartOpen}
        items={cart}
        pouchUrls={pouchUrls}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemoveItem={removeCartItem}
        onClearCart={() => setCart([])}
      />

      <StoreModal
        open={storeOpen}
        onClose={() => setStoreOpen(false)}
        onJumpToBundle={() => navigateToSection('range')}
        onOpenCatalog={() => setCatalogOpen(true)}
      />

      <CatalogModal
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        onAddProduct={addCatalogProductToCart}
        onOpenCart={() => setCartOpen(true)}
        cartCount={cartSummary.totalCount}
      />
    </>
  );
}
