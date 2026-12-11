import {
  BlendAssetInput,
  BlendDisplayMode,
  ProcessedBlendAsset,
  clearProcessedAssetsCache,
  loadIngredientBits,
  loadSingleBlendAsset,
} from '../lib/assetProcessor';
import { flyPacksToCart } from '../lib/flyToCart';
import {
  PackState,
  clamp,
  computeArcPackState,
  computePinY,
  computeSection2Progress,
  computeStormPiece,
  computeTravellerState,
  createStormSeeds,
  entranceEase,
  getHeroArcPoolSlots,
  glideEase,
  lerp,
  mixHex,
  sineEaseInOut,
} from '../lib/math';
import { computeMobileHeroTitleLayout, computeTitleFontSize } from '../lib/packGeometry';
import {
  BundleSlotSelection,
  ShopifyCartError,
  aggregateBundleItems,
} from '../lib/shopifyCart';
import { ThreePackStage } from '../lib/threeStage';

interface BlendConfig extends BlendAssetInput {
  productId?: number;
  displayMode?: BlendDisplayMode;
  productUrl: string;
  variantId: number | null;
  variantAmbiguous: boolean;
  variantInvalid?: boolean;
  priceCents: number;
  available: boolean;
  productLinked: boolean;
  bitIndex?: number;
}

interface ExperiencePayload {
  blends: BlendConfig[];
  rangeItems?: BlendConfig[];
  initialBlendIndex: number;
  ingredientsSheetUrl: string;
  introEnabled: boolean;
  introVideoUrl: string;
  autoplayDefault: boolean;
  designMode: boolean;
}

const STEP_FLIP_ANGLES = [0, 180, 360, 720];

const FLOATING_BITS = [
  { xFrac: 0.12, yFrac: 0.2, baseU: 120, rot: -18, bitIndex: 0, hideOnMobile: false },
  { xFrac: 0.86, yFrac: 0.18, baseU: 96, rot: 22, bitIndex: 2, hideOnMobile: true },
  { xFrac: 0.07, yFrac: 0.74, baseU: 84, rot: 12, bitIndex: 3, hideOnMobile: false },
  { xFrac: 0.655, yFrac: 0.15, baseU: 78, rot: -10, bitIndex: 4, hideOnMobile: true },
  { xFrac: 0.205, yFrac: 0.885, baseU: 70, rot: 30, bitIndex: 1, hideOnMobile: true },
];

const INSIDE_STEP_COPY = [
  { lines: ['ECHTE BOHNE,', 'ZUERST'], caption: ['Sonnengereifte Arabica,', 'kräftige Robusta. Rein & pur.'] },
  { lines: ['LANGSAM GERÖSTET,', 'VOLLES AROMA'], caption: ['Schonende Trommelröstung.', 'Keine Kompromisse.'] },
  { lines: ['FRISCH', 'VERSIEGELT'], caption: ['Morgens geröstet.', 'Mittags aromaversiegelt.'] },
  { lines: [], caption: ['Italienische Tradition.', 'Meisterhaft abgestimmt.'] },
];

class GustoExperienceController {
  private payload: ExperiencePayload;
  private reducedMotion: boolean;
  private autoplay: boolean;
  private stage: ThreePackStage | null = null;
  private webglFailed = false;
  private destroyed = false;

  // Progressive lazy-loading caches & queue
  private processedBlends = new Map<number, ProcessedBlendAsset>();
  private processedRange = new Map<number, ProcessedBlendAsset>();
  private bitUrls: string[] = [];
  private textureQueue: Array<{ kind: 'blend' | 'range'; index: number; priority: number }> = [];
  private queuedOrDoneKeys = new Set<string>();
  private activeTextureWorkers = 0;

  private frameHandle = 0;
  private glideRaf = 0;
  private timers: number[] = [];
  private observers: IntersectionObserver[] = [];
  private cleanups: Array<() => void> = [];
  private sectionObservers: IntersectionObserver[] = [];
  private sectionCleanups: Array<() => void> = [];
  private runningAnims: Animation[] = [];

  private activeIndex: number;
  private insideStep = 0;
  private modalOpen = false;
  private overPack = false;

  private anim = {
    entered: false,
    pos: -2.6,
    target: 0,
    slide: null as null | {
      from: number;
      to: number;
      start: number;
      dur: number;
      dir: 1 | -1;
      swapped: boolean;
      entrance?: boolean;
    },
    reveal: null as null | { color: string; start: number; dur: number },
    flip: {
      currentAngle: 0,
      fromAngle: 0,
      toAngle: 0,
      start: 0,
      dur: 0,
      active: false,
      lastStep: 0,
    },
    poke: { active: false, start: 0 },
    cardHover: { idx: null as number | null, tx: 0, ty: 0 },
    lastInteraction: performance.now(),
    dragging: false,
    mobileCardsCentered: false,
  };

  // Range 3-pack builder state (completely separated from hero showcase products)
  private slots: Array<number | null> = [null, null, null];
  private rangeTouched = false;
  private rangeAutoFilled = false;
  private rangeSubmitting = false;

  // Dynamic DOM references
  private canvasEl: HTMLCanvasElement | null = null;
  private heroEl: HTMLElement | null = null;
  private revealEl: HTMLElement | null = null;
  private ringsEl: HTMLElement | null = null;
  private arcHitEl: HTMLElement | null = null;
  private titleEl: HTMLElement | null = null;
  private countEl: HTMLElement | null = null;
  private playBtn: HTMLElement | null = null;
  private heroStackEl: HTMLElement | null = null;
  private autoBtn: HTMLElement | null = null;
  private heroFallbackImg: HTMLImageElement | null = null;
  private bitsContainer: HTMLElement | null = null;
  private heroBitImgs: HTMLImageElement[] = [];

  private insideEl: HTMLElement | null = null;
  private inBarEl: HTMLElement | null = null;
  private inDarkEl: HTMLElement | null = null;
  private inFrontEl: HTMLElement | null = null;
  private inFrontContentEl: HTMLElement | null = null;
  private inHeadEl: HTMLElement | null = null;
  private inNumEl: HTMLElement | null = null;
  private inCapEl: HTMLElement | null = null;
  private backFrameEl: HTMLElement | null = null;
  private frontFrameEl: HTMLElement | null = null;
  private insideFallbackImg: HTMLImageElement | null = null;
  private stormImgs: HTMLImageElement[] = [];

  private shopEl: HTMLElement | null = null;
  private cardsStripEl: HTMLElement | null = null;
  private pkEls: Array<HTMLElement | null> = [];
  private rangeEl: HTMLElement | null = null;
  private navEl: HTMLElement | null = null;
  private basketEl: HTMLElement | null = null;

  constructor(payload: ExperiencePayload) {
    this.payload = {
      ...payload,
      blends: Array.isArray(payload.blends) ? payload.blends : [],
      rangeItems: Array.isArray(payload.rangeItems) ? payload.rangeItems : [],
    };
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.autoplay =
      Boolean(payload.autoplayDefault) &&
      !this.reducedMotion &&
      this.payload.blends.length > 1;
    this.activeIndex = clamp(
      payload.initialBlendIndex || 0,
      0,
      Math.max(0, this.payload.blends.length - 1)
    );
    this.anim.target = this.activeIndex;
    this.anim.pos = this.activeIndex;
  }

  private get rangeItems(): BlendConfig[] {
    return this.payload.rangeItems || [];
  }

  private setTimeoutTracked(fn: () => void, ms: number): number {
    const id = window.setTimeout(fn, ms);
    this.timers.push(id);
    return id;
  }

  private addWinListener<K extends keyof WindowEventMap>(
    type: K,
    listener: (ev: WindowEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions
  ) {
    window.addEventListener(type, listener as EventListener, options);
    this.cleanups.push(() =>
      window.removeEventListener(type, listener as EventListener, options)
    );
  }

  private addSectionListener(
    target: EventTarget | null,
    type: string,
    listener: (ev: Event) => void,
    options?: boolean | AddEventListenerOptions
  ) {
    if (!target) return;
    target.addEventListener(type, listener, options);
    this.sectionCleanups.push(() => target.removeEventListener(type, listener, options));
  }

  private clearSectionBindings() {
    this.sectionObservers.forEach((o) => o.disconnect());
    this.sectionObservers = [];
    this.sectionCleanups.forEach((fn) => fn());
    this.sectionCleanups = [];
  }

  refreshSections() {
    if (this.destroyed) return;
    this.clearSectionBindings();
    this.queryDom();
    if (!this.heroEl) {
      this.destroy();
      return;
    }
    this.bindHeroControls();
    this.bindInsideControls();
    this.bindShopSection();
    this.bindRangeBuilder();
    if (this.bitUrls.length > 0) {
      this.populateHeroBits(this.bitUrls);
      this.populateStormPieces(this.bitUrls);
    }
    this.syncLiveCardClass();
    this.processedBlends.forEach((asset, i) => this.applyBlendAssetToDom(i, asset));
    this.processedRange.forEach((asset, i) => this.applyRangeAssetToDom(i, asset));
    this.renderRangeSlots();
    this.stage?.resize(window.innerWidth, window.innerHeight);
  }

  queryDom() {
    this.canvasEl = document.getElementById('gl') as HTMLCanvasElement | null;
    this.heroEl = document.getElementById('flavors');
    this.revealEl = this.heroEl?.querySelector('.reveal') as HTMLElement | null;
    this.ringsEl = this.heroEl?.querySelector('.rings') as HTMLElement | null;
    this.arcHitEl = this.heroEl?.querySelector('.arc-hit') as HTMLElement | null;
    this.titleEl = document.getElementById('title');
    this.countEl = document.getElementById('count');
    this.playBtn = document.getElementById('play');
    this.heroStackEl = this.heroEl?.querySelector('.hero-cta-stack') as HTMLElement | null;
    this.autoBtn = document.getElementById('auto');
    this.heroFallbackImg = this.heroEl?.querySelector(
      '[data-hero-fallback-img]'
    ) as HTMLImageElement | null;
    this.bitsContainer = this.heroEl?.querySelector('.bits') as HTMLElement | null;

    this.insideEl = document.getElementById('inside');
    this.inBarEl = document.getElementById('inBar');
    this.inDarkEl = this.insideEl?.querySelector('.in-dark') as HTMLElement | null;
    this.inFrontEl = document.getElementById('inFront');
    this.inFrontContentEl = this.inFrontEl?.querySelector(
      '[data-infront-content]'
    ) as HTMLElement | null;
    this.inHeadEl = this.inFrontEl?.querySelector('.in-head') as HTMLElement | null;
    this.inNumEl = this.insideEl?.querySelector('.in-num') as HTMLElement | null;
    this.inCapEl = this.inFrontEl?.querySelector('.in-cap') as HTMLElement | null;
    this.backFrameEl = this.insideEl?.querySelector('.scaled-frame') as HTMLElement | null;
    this.frontFrameEl = this.inFrontEl?.querySelector('.scaled-frame') as HTMLElement | null;
    this.insideFallbackImg = this.inBarEl?.querySelector(
      '[data-inside-fallback-img]'
    ) as HTMLImageElement | null;

    this.shopEl = document.getElementById('shop');
    this.cardsStripEl = this.shopEl?.querySelector('.cards') as HTMLElement | null;
    this.pkEls = this.payload.blends.map(
      (_, i) =>
        (this.shopEl?.querySelector(
          `[data-shop-card="${i}"] [data-shop-pack-img]`
        ) as HTMLElement | null) || null
    );

    this.rangeEl = document.getElementById('range');
    this.navEl = document.querySelector('.site-nav');
    this.basketEl = document.querySelector('.nav-basket');
  }

  private syncLiveCardClass() {
    this.shopEl?.querySelectorAll<HTMLElement>('[data-shop-card]').forEach((card, cIdx) => {
      card.classList.toggle('live', cIdx === this.activeIndex);
    });
  }

  init() {
    this.queryDom();
    if (!this.heroEl) return;

    const activeBlend = this.payload.blends[this.activeIndex];
    if (activeBlend) {
      document.documentElement.style.setProperty('--flav', activeBlend.color);
    }

    this.syncLiveCardClass();
    this.initWebGL();
    this.initIntro();
    this.bindHeroControls();
    this.bindInsideControls();
    this.bindShopSection();
    this.bindRangeBuilder();
    this.bindWheelAndKeys();
    this.bindModalStateListener();
    this.startProgressiveTexturePipeline();
    if (activeBlend) {
      this.updateTitleDisplay(activeBlend.name, 1, false);
    }
    this.updateAutoplayBtn();
    this.startLoop();
  }

  private initWebGL() {
    if (!this.canvasEl) {
      this.enableNoWebglFallback();
      return;
    }
    try {
      this.stage = new ThreePackStage(this.canvasEl, {
        onContextLost: () => this.enableNoWebglFallback(),
        onContextRestored: () => {
          this.webglFailed = false;
          document.body.classList.remove('gusto-no-webgl');
          if (this.stage) {
            this.stage.initSlots(
              this.payload.blends.length,
              this.payload.blends.map((b) =>
                b.displayMode === 'flat' ? 'flat' : 'pouch'
              )
            );
            this.processedBlends.forEach((asset, idx) =>
              this.stage?.setBlendAsset(idx, asset)
            );
          }
        },
      });
      this.stage.initSlots(
        this.payload.blends.length,
        this.payload.blends.map((b) =>
          b.displayMode === 'flat' ? 'flat' : 'pouch'
        )
      );
      if (this.stage.isSoftwareGl) {
        document.body.classList.add('sw-gl');
      }
      this.addWinListener('resize', () => {
        this.stage?.resize(window.innerWidth, window.innerHeight);
        this.updateTitleSize();
      });
    } catch (err) {
      console.warn('WebGL initialization failed, switching to 2D fallback:', err);
      this.enableNoWebglFallback();
    }
  }

  private enableNoWebglFallback() {
    this.webglFailed = true;
    document.body.classList.add('gusto-no-webgl');
    const activeBlend = this.payload.blends[this.activeIndex];
    const fallbackUrl =
      this.processedBlends.get(this.activeIndex)?.frontUrl ||
      activeBlend?.imageUrl ||
      '';
    if (this.heroFallbackImg && fallbackUrl) this.heroFallbackImg.src = fallbackUrl;
    if (this.insideFallbackImg && fallbackUrl) this.insideFallbackImg.src = fallbackUrl;
  }

  private enqueueTextureTask(
    kind: 'blend' | 'range',
    index: number,
    priority: number
  ) {
    if (this.destroyed) return;
    if (kind === 'blend' && (index < 0 || index >= this.payload.blends.length)) return;
    if (kind === 'range' && (index < 0 || index >= this.rangeItems.length)) return;

    const key = `${kind}:${index}`;
    const existing = this.textureQueue.find(
      (item) => item.kind === kind && item.index === index
    );
    if (existing) {
      if (priority < existing.priority) {
        existing.priority = priority;
        this.textureQueue.sort((a, b) => a.priority - b.priority);
      }
      return;
    }

    if (this.queuedOrDoneKeys.has(key)) return;
    this.queuedOrDoneKeys.add(key);
    this.textureQueue.push({ kind, index, priority });
    this.textureQueue.sort((a, b) => a.priority - b.priority);
    this.pumpTextureQueue();
  }

  private prioritizeHeroWindow(centerIdx: number) {
    const n = this.payload.blends.length;
    if (n === 0) return;

    this.enqueueTextureTask('blend', ((centerIdx % n) + n) % n, 0);
    if (n > 1) {
      this.enqueueTextureTask('blend', (((centerIdx + 1) % n) + n) % n, 1);
      this.enqueueTextureTask('blend', (((centerIdx - 1) % n) + n) % n, 1);
    }
    if (n > 3) {
      this.enqueueTextureTask('blend', (((centerIdx + 2) % n) + n) % n, 2);
      this.enqueueTextureTask('blend', (((centerIdx - 2) % n) + n) % n, 2);
    }
  }

  private pumpTextureQueue() {
    if (this.destroyed) return;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 820;
    const maxConcurrency = isMobile ? 1 : 2;

    while (
      this.activeTextureWorkers < maxConcurrency &&
      this.textureQueue.length > 0
    ) {
      const next = this.textureQueue.shift()!;
      const source =
        next.kind === 'blend'
          ? this.payload.blends[next.index]
          : this.rangeItems[next.index];
      if (!source) continue;

      this.activeTextureWorkers++;
      loadSingleBlendAsset(source, { isMobile })
        .then((res) => {
          if (this.destroyed) return;
          if (next.kind === 'blend') {
            this.processedBlends.set(next.index, res);
            this.stage?.setBlendAsset(next.index, res);
            this.applyBlendAssetToDom(next.index, res);
          } else {
            this.processedRange.set(next.index, res);
            this.applyRangeAssetToDom(next.index, res);
          }
        })
        .catch((err) => {
          console.warn(`Texture load warning (${next.kind} #${next.index}):`, err);
        })
        .finally(() => {
          this.activeTextureWorkers--;
          if (!this.destroyed && this.textureQueue.length > 0) {
            requestAnimationFrame(() => this.pumpTextureQueue());
          }
        });
    }
  }

  private applyBlendAssetToDom(index: number, asset: ProcessedBlendAsset) {
    if (asset.displayMode === 'pouch') {
      const pk = this.pkEls[index];
      if (pk instanceof HTMLImageElement && asset.frontUrl) {
        pk.src = asset.frontUrl;
      }
    }
    if (index === this.activeIndex && asset.frontUrl) {
      if (this.heroFallbackImg) this.heroFallbackImg.src = asset.frontUrl;
      if (this.insideFallbackImg) this.insideFallbackImg.src = asset.frontUrl;
    }
  }

  private applyRangeAssetToDom(index: number, asset: ProcessedBlendAsset) {
    const thumbImg = this.rangeEl?.querySelector<HTMLImageElement>(
      `[data-builder-thumb="${index}"] .thumb-pack`
    );
    if (thumbImg && asset.frontUrl) {
      thumbImg.src = asset.frontUrl;
    }
    if (this.slots.some((s) => s === index)) {
      this.renderRangeSlots();
    }
  }

  private startProgressiveTexturePipeline() {
    // 1. Load ingredient bits sprite for hero & inside storm
    if (this.payload.ingredientsSheetUrl) {
      loadIngredientBits(this.payload.ingredientsSheetUrl)
        .then((urls) => {
          if (this.destroyed) return;
          this.bitUrls = urls;
          this.populateHeroBits(urls);
          this.populateStormPieces(urls);
        })
        .catch((err) => {
          console.warn('Ingredient bits warning:', err);
        });
    }

    // 2. Immediately load active hero pack + immediate neighbors only
    this.prioritizeHeroWindow(this.activeIndex);

    // 3. Defer remaining Shop & Range products until user scrolls near them (or designMode)
    const queueRemainingBlends = () => {
      for (let i = 0; i < this.payload.blends.length; i++) {
        this.enqueueTextureTask('blend', i, 3);
      }
    };
    const queueRangeItems = () => {
      for (let i = 0; i < this.rangeItems.length; i++) {
        this.enqueueTextureTask('range', i, 4);
      }
    };

    if (this.payload.designMode || typeof IntersectionObserver === 'undefined') {
      queueRemainingBlends();
      queueRangeItems();
      return;
    }

    if (this.shopEl && this.payload.blends.length > 0) {
      const shopObs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            queueRemainingBlends();
            shopObs.disconnect();
          }
        },
        { rootMargin: '450px 0px' }
      );
      shopObs.observe(this.shopEl);
      this.observers.push(shopObs);
    }

    if (this.rangeEl && this.rangeItems.length > 0) {
      const rangeObs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            queueRangeItems();
            rangeObs.disconnect();
          }
        },
        { rootMargin: '450px 0px' }
      );
      rangeObs.observe(this.rangeEl);
      this.observers.push(rangeObs);
    }
  }

  private populateHeroBits(bitUrls: string[]) {
    if (!this.bitsContainer || bitUrls.length === 0) return;
    const isMobile = window.innerWidth < 820;
    this.bitsContainer.innerHTML = '';
    this.heroBitImgs = [];

    FLOATING_BITS.forEach((cfg) => {
      if (isMobile && cfg.hideOnMobile) return;
      const url = bitUrls[cfg.bitIndex % bitUrls.length];
      if (!url) return;
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.className = 'hero-bit';
      const mult = isMobile ? 1.3 : 1;
      img.style.left = `${cfg.xFrac * 100}%`;
      img.style.top = `${cfg.yFrac * 100}%`;
      img.style.width = `calc(${cfg.baseU * mult} * var(--u))`;
      img.style.height = `calc(${cfg.baseU * mult} * var(--u))`;
      img.style.transform = `translate(-50%, -50%) rotate(${cfg.rot}deg)`;
      img.style.objectFit = 'contain';
      this.bitsContainer!.appendChild(img);
      this.heroBitImgs.push(img);
    });

    if (this.anim.entered) {
      this.startHeroBitsDrift();
    }
  }

  private startHeroBitsDrift() {
    this.heroBitImgs.forEach((el, i) => {
      if (this.reducedMotion) {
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
      this.runningAnims.push(fade, drift);
    });
  }

  private populateStormPieces(bitUrls: string[]) {
    const stormLayer = this.inFrontEl?.querySelector('.storm-layer');
    if (!stormLayer || bitUrls.length === 0) return;
    const activeBit = this.payload.blends[this.activeIndex]?.bitIndex ?? 0;
    const seeds = createStormSeeds(activeBit, 20, bitUrls.length);
    stormLayer.innerHTML = '';
    this.stormImgs = [];

    seeds.forEach((seed) => {
      const url = bitUrls[seed.bitIndex] || bitUrls[0];
      if (!url) return;
      const init = computeStormPiece(seed, 0, window.innerWidth, window.innerHeight);
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.className = 'storm-piece';
      img.style.width = `${init.sizePx}px`;
      img.style.height = `${init.sizePx}px`;
      img.style.objectFit = 'contain';
      img.style.opacity = '0';
      stormLayer.appendChild(img);
      this.stormImgs.push(img);
    });
  }

  private initIntro() {
    const introEl = document.getElementById('intro');
    const skipParams = new URLSearchParams(window.location.search).get('autostart') === '1';
    const shouldSkip =
      !introEl ||
      !this.payload.introEnabled ||
      this.payload.designMode ||
      this.reducedMotion ||
      this.payload.blends.length === 0 ||
      skipParams;

    if (shouldSkip) {
      introEl?.remove();
      document.body.classList.remove('locked');
      this.enterHero(true);
      return;
    }

    document.body.classList.add('locked');
    const introCanvas = introEl.querySelector<HTMLCanvasElement>('[data-intro-canvas]');
    const introVideo = introEl.querySelector<HTMLVideoElement>('[data-intro-video]');
    const introStamp = introEl.querySelector<HTMLElement>('.intro-stamp');
    const skipBtn = introEl.querySelector<HTMLButtonElement>('.skip-pill');

    let phase: 'burst' | 'stamp' | 'done' = 'burst';
    let burstRaf = 0;

    const finish = () => {
      if (phase === 'done' || this.destroyed) return;
      phase = 'done';
      cancelAnimationFrame(burstRaf);
      introEl.classList.add('done');
      document.body.classList.remove('locked');
      this.enterHero(false);
      this.setTimeoutTracked(() => introEl.remove(), 520);
    };

    skipBtn?.addEventListener('click', finish);

    if (introVideo && this.payload.introVideoUrl) {
      const startVid = () => {
        try {
          introVideo.currentTime = 0.55;
          introVideo
            .play()
            .then(() => {
              if (phase === 'burst') introVideo.style.opacity = '1';
            })
            .catch(() => {});
        } catch {
          // Keep procedural burst visible
        }
      };
      if (introVideo.readyState >= 3) startVid();
      else introVideo.addEventListener('canplay', startVid, { once: true });
      introVideo.addEventListener('error', () => {
        introVideo.style.opacity = '0';
      });
    }

    if (introCanvas) {
      const ctx = introCanvas.getContext('2d');
      if (ctx) {
        const particles = Array.from({ length: 24 }, (_, i) => ({
          bitIdx: i % 5,
          angle: (i / 24) * Math.PI * 2 + (i % 3) * 0.25,
          speed: 0.75 + ((i * 37) % 10) * 0.08,
          rot: (i * 45) % 360,
          rotSpeed: (i % 2 === 0 ? 1 : -1) * (90 + (i % 5) * 35),
          delay: (i % 6) * 0.08,
          scale: 0.7 + (i % 4) * 0.25,
        }));

        const resizeBurst = () => {
          introCanvas.width = window.innerWidth;
          introCanvas.height = window.innerHeight;
        };
        resizeBurst();
        this.addWinListener('resize', resizeBurst);

        const start = performance.now();
        const drawBurst = (now: number) => {
          if (phase !== 'burst' || this.destroyed) return;
          const t = (now - start) / 1000;
          const w = introCanvas.width;
          const h = introCanvas.height;
          const cx = w / 2;
          const cy = h / 2;
          const maxR = Math.hypot(w, h) * 0.62;
          const baseColor =
            this.payload.blends[this.activeIndex]?.color || '#9fb0e3';

          ctx.fillStyle = baseColor;
          ctx.fillRect(0, 0, w, h);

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
            const alpha =
              Math.min(1, progress * 3.5) * Math.max(0, 1 - Math.max(0, progress - 0.9) * 2);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(x, y);
            ctx.rotate(((p.rot + p.rotSpeed * localT) * Math.PI) / 180);
            ctx.fillStyle = '#3b2416';
            ctx.beginPath();
            ctx.ellipse(0, 0, sz * 0.28, sz * 0.19, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          if (t < 4.0) burstRaf = requestAnimationFrame(drawBurst);
        };
        burstRaf = requestAnimationFrame(drawBurst);
      }
    }

    this.setTimeoutTracked(() => {
      if (phase !== 'burst') return;
      phase = 'stamp';
      introEl.classList.add('cream');
      if (introVideo) introVideo.style.opacity = '0';
      if (introCanvas) introCanvas.style.display = 'none';
      if (introStamp) introStamp.hidden = false;
    }, 3600);

    this.setTimeoutTracked(finish, 4350);
    this.setTimeoutTracked(finish, 8500);
  }

  private enterHero(immediate: boolean) {
    if (this.anim.entered) return;
    this.anim.entered = true;
    this.anim.lastInteraction = performance.now();

    this.navEl?.classList.add('entered');
    this.ringsEl?.classList.add('entered');
    this.playBtn?.classList.add('entered');
    this.countEl?.classList.add('entered');
    this.autoBtn?.classList.add('entered');
    this.startHeroBitsDrift();
    this.updateTitleSize();

    if (immediate || this.reducedMotion || this.payload.blends.length === 0) {
      this.anim.pos = this.activeIndex;
      this.anim.target = this.activeIndex;
      this.anim.slide = null;
    } else {
      this.anim.pos = this.activeIndex - 2.6;
      this.anim.target = this.activeIndex;
      this.anim.slide = {
        from: this.activeIndex - 2.6,
        to: this.activeIndex,
        start: performance.now(),
        dur: 1700,
        dir: 1,
        swapped: true,
        entrance: true,
      };
    }
  }

  private updateTitleSize() {
    if (!this.titleEl) return;
    const blend = this.payload.blends[this.activeIndex];
    if (!blend) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const heroHeight = this.heroEl?.offsetHeight || vh;
    const mobile = vw < 820;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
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

      const hasNextButton = Boolean(this.playBtn && !this.playBtn.hidden);
      const layout = computeMobileHeroTitleLayout({
        name: blend.name,
        viewportWidth: vw,
        viewportHeight: heroHeight,
        hasNextButton,
        navBottomReservePx: measuredNavReserve,
        measureWidthAt100Px: (text) => ctx.measureText(text).width,
      });

      if (this.heroStackEl) {
        this.heroStackEl.style.setProperty('--hero-play-size', `${layout.playSizePx}px`);
        this.heroStackEl.style.setProperty('--hero-stack-gap', `${layout.stackGapPx}px`);
        this.heroStackEl.style.bottom =
          measuredNavReserve !== undefined
            ? `${layout.bottomReservePx}px`
            : `calc(${layout.bottomReservePx}px + env(safe-area-inset-bottom, 0px))`;
      }

      this.titleEl.style.lineHeight = String(layout.lineHeight);
      this.titleEl.style.fontSize = `${layout.fontSizePx.toFixed(1)}px`;

      // DOM safeguard: verify real wrapped box fits within reserved vertical band & horizontal width
      let currentPx = layout.fontSizePx;
      for (let i = 0; i < 16; i++) {
        const rect = this.titleEl.getBoundingClientRect();
        const fitsHeight = rect.height <= layout.availableTitleHeightPx + 1;
        const fitsWidth = this.titleEl.scrollWidth <= this.titleEl.clientWidth + 1;
        if ((fitsHeight && fitsWidth) || currentPx <= 15) break;
        currentPx = Math.max(15, currentPx - 1);
        this.titleEl.style.fontSize = `${currentPx.toFixed(1)}px`;
      }
    } else {
      if (this.heroStackEl) {
        this.heroStackEl.style.removeProperty('--hero-play-size');
        this.heroStackEl.style.removeProperty('--hero-stack-gap');
        this.heroStackEl.style.bottom = '';
      }
      this.titleEl.style.lineHeight = '';
      const u = Math.min(vw / 1440, vh / 900);
      const measured = ctx.measureText(blend.name).width;
      const px = computeTitleFontSize(96 * u, 760 * u, measured);
      this.titleEl.style.fontSize = `${px.toFixed(1)}px`;
    }
  }

  private renderTitleSpans(name: string) {
    if (!this.titleEl) return;
    const esc = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const words = name.trim().split(/\s+/).filter(Boolean);
    this.titleEl.innerHTML = words
      .map((word) => {
        const chars = Array.from(word)
          .map((ch) => `<span class="title-char">${esc(ch)}</span>`)
          .join('');
        return `<span class="title-word">${chars}</span>`;
      })
      .join(' ');
    this.updateTitleSize();
  }

  private updateTitleDisplay(name: string, dir: 1 | -1, animate: boolean) {
    const countStr = String(this.activeIndex + 1).padStart(2, '0');
    if (!animate || this.reducedMotion) {
      this.renderTitleSpans(name);
      if (this.countEl) this.countEl.textContent = countStr;
      return;
    }

    if (this.countEl) {
      const cEl = this.countEl;
      cEl.animate(
        [
          { translate: '0 0px', opacity: 1 },
          { translate: '0 -10px', opacity: 0 },
        ],
        { duration: 220, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' }
      );
      this.setTimeoutTracked(() => {
        cEl.textContent = countStr;
        cEl.animate(
          [
            { translate: '0 14px', opacity: 0 },
            { translate: '0 0px', opacity: 1 },
          ],
          { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
      }, 60);
    }

    if (this.titleEl) {
      const oldChars = Array.from(this.titleEl.querySelectorAll<HTMLElement>('.title-char'));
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

      this.setTimeoutTracked(() => {
        this.renderTitleSpans(name);
        requestAnimationFrame(() => {
          const newChars = Array.from(
            this.titleEl?.querySelectorAll<HTMLElement>('.title-char') ?? []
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
      }, 120);
    }
  }

  private commitRecipeChange(newTarget: number, dir: 1 | -1, immediate = false) {
    const n = this.payload.blends.length;
    if (n === 0) return;
    const idx = ((Math.round(newTarget) % n) + n) % n;
    const blend = this.payload.blends[idx];
    if (!blend || (this.activeIndex === idx && !immediate)) return;

    this.activeIndex = idx;
    this.heroEl?.setAttribute('data-active-blend', blend.id);
    this.prioritizeHeroWindow(idx);
    this.syncLiveCardClass();

    const frontUrl = this.processedBlends.get(idx)?.frontUrl || blend.imageUrl;
    if (this.heroFallbackImg && frontUrl) this.heroFallbackImg.src = frontUrl;
    if (this.insideFallbackImg && frontUrl) this.insideFallbackImg.src = frontUrl;

    if (this.insideStep === 3) {
      this.updateInsideStepUI(3, blend.name, false);
    }

    this.updateTitleDisplay(blend.name, dir, !immediate);

    if (immediate || this.reducedMotion) {
      document.documentElement.style.setProperty('--flav', blend.color);
      if (this.revealEl) {
        this.revealEl.style.setProperty('--rv', 'transparent');
        this.revealEl.style.maskImage = '';
        this.revealEl.style.webkitMaskImage = '';
      }
      this.anim.reveal = null;
      return;
    }

    if (this.anim.reveal) {
      document.documentElement.style.setProperty('--flav', this.anim.reveal.color);
    }
    this.anim.reveal = {
      color: blend.color,
      start: performance.now(),
      dur: 420,
    };
    this.revealEl?.style.setProperty('--rv', blend.color);
  }

  goToSlot(newTarget: number, customDur?: number) {
    if (this.payload.blends.length <= 1) return;
    this.anim.lastInteraction = performance.now();
    const rounded = Math.round(newTarget);
    const dist = Math.abs(rounded - this.anim.pos);
    const dir: 1 | -1 = rounded >= this.anim.pos ? 1 : -1;
    this.anim.target = rounded;
    this.prioritizeHeroWindow(rounded);

    if (this.reducedMotion) {
      this.anim.pos = rounded;
      this.anim.slide = null;
      this.commitRecipeChange(rounded, dir, true);
      return;
    }

    const extraSlots = Math.max(0, Math.round(dist) - 1);
    const dur = customDur ?? 650 + extraSlots * 160;
    this.anim.slide = {
      from: this.anim.pos,
      to: rounded,
      start: performance.now(),
      dur,
      dir,
      swapped: false,
    };
  }

  private updateAutoplayBtn() {
    if (!this.autoBtn) return;
    this.autoBtn.setAttribute('aria-pressed', String(this.autoplay));
    const ring = this.autoBtn.querySelector('.auto-ring');
    if (ring) {
      ring.innerHTML = this.autoplay
        ? '<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><rect x="2" y="1.5" width="2" height="7" rx="1"/><rect x="6" y="1.5" width="2" height="7" rx="1"/></svg>'
        : '<svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M2.5 1.7a.5.5 0 0 1 .76-.43l5.3 3.3a.5.5 0 0 1 0 .86l-5.3 3.3a.5.5 0 0 1-.76-.43V1.7z"/></svg>';
    }
  }

  private bindHeroControls() {
    const canCarousel = this.payload.blends.length > 1;
    this.addSectionListener(this.playBtn, 'click', () => {
      if (canCarousel) this.goToSlot(this.anim.target + 1);
    });

    this.addSectionListener(this.autoBtn, 'click', () => {
      if (!canCarousel) return;
      this.anim.lastInteraction = performance.now();
      this.autoplay = !this.autoplay;
      this.updateAutoplayBtn();
    });

    document.fonts?.ready.then(() => this.updateTitleSize());

    const hitEl = this.arcHitEl;
    if (!hitEl || !canCarousel) return;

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
      const heroH = this.heroEl?.offsetHeight || vh;
      const mobile = vw < 820;
      const u = mobile ? Math.min(vw / 560, heroH / 980) : Math.min(vw / 1440, vh / 900);
      return Math.max(80, 245 * u * (mobile ? 1.02 : 1));
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !this.anim.entered) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      lastX = e.clientX;
      lastT = performance.now();
      pos0 = this.anim.pos;
      velocity = 0;
      didDrag = false;
      this.anim.lastInteraction = lastT;
    };

    const onMove = (e: PointerEvent) => {
      if (pointerId === null) {
        if (e.pointerType === 'mouse' && this.stage && this.anim.entered) {
          const hit = this.stage.pickSlotDelta(e.clientX, e.clientY);
          const nextOver = hit !== null;
          if (nextOver !== this.overPack) {
            this.overPack = nextOver;
            hitEl.classList.toggle('over-pack', nextOver);
          }
        }
        return;
      }
      if (e.pointerId !== pointerId) return;

      const dxTotal = e.clientX - startX;
      if (!didDrag && Math.abs(dxTotal) > 6) {
        didDrag = true;
        this.anim.slide = null;
        this.anim.dragging = true;
        document.body.classList.add('dragging');
        try {
          hitEl.setPointerCapture(pointerId);
        } catch {
          // Ignore
        }
      }

      if (didDrag) {
        const slotPx = getSlotPx();
        const now = performance.now();
        const dt = Math.max(4, now - lastT);
        const stepPos = (lastX - e.clientX) / slotPx;
        velocity = velocity * 0.6 + (stepPos / dt) * 0.4;
        lastX = e.clientX;
        lastT = now;
        this.anim.pos = pos0 - dxTotal / slotPx;
        this.anim.lastInteraction = now;
      }
    };

    const finishDrag = (e: PointerEvent, isCancel = false) => {
      if (pointerId !== e.pointerId) return;
      const wasDrag = didDrag;
      pointerId = null;
      didDrag = false;
      this.anim.dragging = false;
      document.body.classList.remove('dragging');
      try {
        if (hitEl.hasPointerCapture(e.pointerId)) {
          hitEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      if (wasDrag) {
        const curPos = this.anim.pos;
        if (isCancel && Math.abs(curPos - Math.round(curPos)) < 0.02) {
          this.anim.pos = Math.round(curPos);
          return;
        }
        const flickShift = clamp(velocity * 220, -2, 2);
        const snapTo = Math.round(curPos + flickShift);
        const dur = Math.max(380, 650 * Math.min(1, Math.abs(snapTo - curPos) + 0.35));
        this.goToSlot(snapTo, dur);
      } else if (!isCancel && this.stage) {
        const deltaK = this.stage.pickSlotDelta(e.clientX, e.clientY);
        if (deltaK !== null && deltaK !== 0) {
          this.goToSlot(this.anim.target + deltaK);
        } else if (deltaK === 0) {
          this.goToSlot(this.anim.target + 1);
        }
      }
    };

    this.addSectionListener(hitEl, 'pointerdown', onDown as EventListener);
    this.addSectionListener(window, 'pointermove', onMove as EventListener);
    this.addSectionListener(window, 'pointerup', ((e: PointerEvent) =>
      finishDrag(e, false)) as EventListener);
    this.addSectionListener(window, 'pointercancel', ((e: PointerEvent) =>
      finishDrag(e, true)) as EventListener);
  }

  private updateInsideStepUI(stepIdx: number, blendName: string, stepChanged: boolean) {
    const lines =
      stepIdx === 3
        ? (blendName ? blendName.split(' ') : ['DEINE SORTE'])
        : INSIDE_STEP_COPY[stepIdx]?.lines ?? INSIDE_STEP_COPY[0].lines;
    const caption =
      INSIDE_STEP_COPY[stepIdx]?.caption ?? INSIDE_STEP_COPY[0].caption;
    const hasLong = stepIdx === 3 && lines.some((w) => w.length > 9);

    const applyText = () => {
      if (this.inHeadEl) {
        this.inHeadEl.style.fontSize = hasLong ? '0.72em' : '';
        this.inHeadEl.innerHTML = lines
          .map((l) => `<span class="block">${l}</span>`)
          .join('');
      }
      if (this.inNumEl) {
        this.inNumEl.textContent = String(stepIdx + 1).padStart(2, '0');
      }
      if (this.inCapEl) {
        this.inCapEl.innerHTML = caption
          .map((l) => `<span class="block">${l}</span>`)
          .join('');
      }
    };

    this.inFrontEl
      ?.querySelectorAll<HTMLButtonElement>('.in-icon-btn')
      .forEach((btn, i) => {
        const active = i === stepIdx;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

    if (this.reducedMotion) {
      applyText();
      return;
    }

    const targets = stepChanged
      ? [this.inHeadEl, this.inNumEl, this.inCapEl]
      : [this.inHeadEl];

    targets.forEach((el) => {
      el?.animate(
        [
          { translate: '0 0px', opacity: 1 },
          { translate: '0 -10px', opacity: 0 },
        ],
        { duration: 240, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' }
      );
    });

    this.setTimeoutTracked(() => {
      applyText();
      targets.forEach((el) => {
        el?.animate(
          [
            { translate: '0 14px', opacity: 0 },
            { translate: '0 0px', opacity: 1 },
          ],
          { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
      });
    }, stepChanged ? 270 : 120);
  }

  private bindInsideControls() {
    this.inFrontEl
      ?.querySelectorAll<HTMLButtonElement>('[data-inside-step]')
      .forEach((btn) => {
        this.addSectionListener(btn, 'click', () => {
          const stepIdx = Number(btn.dataset.insideStep || 0);
          if (!this.insideEl) return;
          const vh = window.innerHeight;
          const totalScroll = this.insideEl.offsetHeight - vh;
          const targetP = stepIdx * 0.19 + 0.095;
          window.scrollTo({
            top: this.insideEl.offsetTop + totalScroll * targetP,
            behavior: this.reducedMotion ? 'auto' : 'smooth',
          });
        });
      });
  }

  private bindShopSection() {
    if (!this.shopEl) return;
    const head = this.shopEl.querySelector('.shop-head');
    const cap = this.shopEl.querySelector('.shop-cap');
    const cards = this.shopEl.querySelector('.cards');
    const errorBox = this.shopEl.querySelector<HTMLElement>('[data-shop-error]');

    const revealAll = () => {
      head?.classList.add('revealed');
      cap?.classList.add('revealed');
      cards?.classList.add('revealed');
    };

    if (this.reducedMotion || this.payload.designMode) {
      revealAll();
    } else {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            revealAll();
            obs.disconnect();
          }
        },
        { threshold: 0.18 }
      );
      obs.observe(this.shopEl);
      this.sectionObservers.push(obs);
    }

    const finePointer = window.matchMedia?.('(pointer: fine)').matches;

    this.shopEl.querySelectorAll<HTMLElement>('[data-shop-card]').forEach((card, idx) => {
      this.addSectionListener(card, 'pointermove', ((e: PointerEvent) => {
        if (!finePointer || this.reducedMotion) return;
        const rect = card.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        card.style.transitionDelay = '0ms';
        card.style.transform = `translateY(-8px) rotateX(${-y * 12}deg) rotateY(${x * 12}deg)`;
        card.style.boxShadow = '0 24px 40px -18px rgba(40, 30, 20, 0.35)';
        this.anim.cardHover = { idx, tx: x, ty: y };
      }) as EventListener);

      this.addSectionListener(card, 'pointerleave', () => {
        card.style.transform = '';
        card.style.boxShadow = 'none';
        this.anim.cardHover = { idx: null, tx: 0, ty: 0 };
      });

      this.addSectionListener(card, 'click', (e) => {
        if ((e.target as HTMLElement).closest('a, button')) return;
        if (idx === this.activeIndex) {
          this.anim.poke = { active: true, start: performance.now() };
        } else if (!this.reducedMotion) {
          this.pkEls[idx]?.animate(
            [
              { transform: 'translateX(-50%) translateZ(30px) scale(1, 1)' },
              { offset: 0.3, transform: 'translateX(-50%) translateZ(30px) scale(1.06, 0.93)' },
              { offset: 0.6, transform: 'translateX(-50%) translateZ(30px) scale(0.97, 1.04)' },
              { transform: 'translateX(-50%) translateZ(30px) scale(1, 1)' },
            ],
            { duration: 500, easing: 'ease-out' }
          );
        }
      });

      const addBtn = card.querySelector<HTMLButtonElement>('[data-shop-add]');
      this.addSectionListener(addBtn, 'click', (async (e: Event) => {
        e.stopPropagation();
        const blend = this.payload.blends[idx];
        if (
          !blend ||
          !blend.productLinked ||
          !blend.variantId ||
          !blend.available ||
          !addBtn ||
          addBtn.disabled
        ) {
          return;
        }
        if (errorBox) errorBox.hidden = true;
        addBtn.disabled = true;

        try {
          await window.GustoTheme!.addToCart([{ id: blend.variantId, quantity: 1 }]);
          const srcEl = this.pkEls[idx] || addBtn;
          const imgUrl = this.processedBlends.get(idx)?.frontUrl || blend.imageUrl;
          flyPacksToCart(
            [{ sourceEl: srcEl, imageUrl: imgUrl, delayMs: 0 }],
            this.basketEl,
            this.reducedMotion,
            () => window.GustoTheme?.bumpBasket(),
            () => {}
          );
        } catch (err) {
          if (errorBox) {
            errorBox.textContent =
              err instanceof ShopifyCartError
                ? err.message
                : 'Artikel konnte nicht hinzugefügt werden.';
            errorBox.hidden = false;
          }
        } finally {
          addBtn.disabled = false;
        }
      }) as EventListener);
    });
  }

  private renderRangeSlots() {
    if (!this.rangeEl) return;
    const items = this.rangeItems;
    const glow = this.rangeEl.querySelector<HTMLElement>('.range-glow');
    const buyBtn = document.getElementById('buy') as HTMLButtonElement | null;

    this.slots.forEach((itemIdx, slotIdx) => {
      const box = this.rangeEl!.querySelector<HTMLElement>(`[data-range-slot="${slotIdx}"]`);
      if (!box) return;
      const item = itemIdx !== null ? items[itemIdx] : null;
      const imgUrl = item
        ? this.processedRange.get(itemIdx!)?.frontUrl || item.imageUrl
        : '';

      if (item) {
        box.innerHTML = `
          ${imgUrl ? `<img src="${imgUrl}" alt="${item.name}" class="slot-pack">` : ''}
          <button type="button" class="slot-btn filled" data-remove-slot="${slotIdx}" aria-label="${
          item.name
        } entfernen">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>`;
      } else {
        box.innerHTML = `<span class="slot-btn pointer-events-none opacity-65" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </span>`;
      }
    });

    items.forEach((_, idx) => {
      const btn = this.rangeEl!.querySelector<HTMLElement>(`[data-builder-thumb="${idx}"]`);
      const badge = btn?.querySelector<HTMLElement>('.thumb-count');
      if (!badge) return;
      const count = this.slots.filter((s) => s === idx).length;
      if (count > 0) {
        badge.hidden = false;
        badge.textContent = count === 1 ? '✓' : String(count);
      } else {
        badge.hidden = true;
      }
    });

    const chosenItems = this.slots
      .filter((s): s is number => s !== null)
      .map((i) => items[i])
      .filter(Boolean);

    const remaining = 3 - chosenItems.length;
    const allValidShopify =
      chosenItems.length === 3 &&
      chosenItems.every((b) => b.productLinked && b.variantId && b.available);

    const sumCents = chosenItems.reduce((acc, b) => acc + (b.priceCents || 0), 0);
    const formattedPrice = window.GustoTheme
      ? window.GustoTheme.formatMoney(sumCents)
      : '';

    if (buyBtn && !this.rangeSubmitting) {
      if (remaining > 0) {
        buyBtn.disabled = true;
        buyBtn.innerHTML = `<span>Noch ${remaining} wählen</span>${
          sumCents > 0
            ? `<span class="buy-price tabular-nums">${formattedPrice}</span>`
            : ''
        }`;
      } else if (!allValidShopify) {
        buyBtn.disabled = true;
        buyBtn.innerHTML = `<span>Varianten im Admin prüfen</span>`;
      } else {
        buyBtn.disabled = false;
        buyBtn.innerHTML = `<span>In den Warenkorb</span><span class="buy-price tabular-nums">${formattedPrice}</span>`;
      }
    }

    if (glow && chosenItems.length > 0) {
      const last = chosenItems[chosenItems.length - 1];
      const rgba = `${mixHex(last.color, last.color, 0)}b8`;
      glow.style.setProperty('--g', rgba);
      glow.classList.remove('pulse');
      void glow.offsetWidth;
      glow.classList.add('pulse');
    }
  }

  private bindRangeBuilder() {
    if (!this.rangeEl) return;
    const head = this.rangeEl.querySelector('.range-head');
    const errorBox = this.rangeEl.querySelector<HTMLElement>('[data-range-error]');
    const buyBtn = document.getElementById('buy') as HTMLButtonElement | null;
    const items = this.rangeItems;

    if (this.reducedMotion || this.payload.designMode) {
      head?.classList.add('revealed');
    }

    const obs = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        head?.classList.add('revealed');
        if (!this.rangeAutoFilled && !this.rangeTouched && items.length > 0) {
          this.rangeAutoFilled = true;
          const n = items.length;
          const picks = [0, 1 % n, 2 % n];
          if (this.reducedMotion || this.payload.designMode) {
            this.slots = picks;
            this.renderRangeSlots();
          } else {
            [250, 410, 570].forEach((delay, sIdx) => {
              this.setTimeoutTracked(() => {
                if (this.rangeTouched) return;
                this.slots[sIdx] = picks[sIdx];
                this.renderRangeSlots();
              }, delay);
            });
          }
        }
      },
      { threshold: 0.3 }
    );
    obs.observe(this.rangeEl);
    this.sectionObservers.push(obs);

    this.addSectionListener(this.rangeEl, 'click', (async (e: Event) => {
      const target = e.target as HTMLElement;
      const rem = target.closest<HTMLElement>('[data-remove-slot]');
      if (rem) {
        this.rangeTouched = true;
        const slotIdx = Number(rem.dataset.removeSlot || 0);
        this.slots[slotIdx] = null;
        this.renderRangeSlots();
        return;
      }

      const thumb = target.closest<HTMLElement>('[data-builder-thumb]');
      if (thumb) {
        const thumbIdx = Number(thumb.dataset.builderThumb || 0);
        if (thumbIdx < 0 || thumbIdx >= items.length) return;
        this.rangeTouched = true;
        const emptyIdx = this.slots.findIndex((s) => s === null);
        if (emptyIdx === -1) return;
        this.slots[emptyIdx] = thumbIdx;
        this.renderRangeSlots();
        return;
      }

      if (target.closest('#buy') && buyBtn && !buyBtn.disabled && !this.rangeSubmitting) {
        const pickedIndices = this.slots.filter(
          (s): s is number => s !== null && s >= 0 && s < items.length
        );
        if (pickedIndices.length !== 3) return;
        if (errorBox) errorBox.hidden = true;

        const selections: BundleSlotSelection[] = pickedIndices.map((i) => {
          const b = items[i];
          return {
            variantId: b.variantId || 0,
            title: b.name,
            priceCents: b.priceCents,
            available: b.available && b.productLinked,
          };
        });

        this.rangeSubmitting = true;
        buyBtn.disabled = true;
        buyBtn.innerHTML = '<span>Wird hinzugefügt...</span>';

        try {
          const cartItems = aggregateBundleItems(selections, '3er-Pack');
          await window.GustoTheme!.addToCart(cartItems);

          const slotImgs = pickedIndices.map((bIdx, i) => ({
            sourceEl:
              this.rangeEl!.querySelector<HTMLElement>(
                `[data-range-slot="${i}"] .slot-pack`
              ) || buyBtn,
            imageUrl: this.processedRange.get(bIdx)?.frontUrl || items[bIdx].imageUrl,
            delayMs: i * 120,
          }));

          flyPacksToCart(
            slotImgs,
            this.basketEl,
            this.reducedMotion,
            () => window.GustoTheme?.bumpBasket(),
            () => {}
          );

          this.rangeTouched = true;
          this.slots = [null, null, null];
          buyBtn.classList.add('added');
          buyBtn.innerHTML = '<span>Im Warenkorb ✓</span>';
          this.setTimeoutTracked(() => {
            buyBtn.classList.remove('added');
            this.rangeSubmitting = false;
            this.renderRangeSlots();
          }, 1600);
        } catch (err) {
          this.rangeSubmitting = false;
          this.renderRangeSlots();
          if (errorBox) {
            errorBox.textContent =
              err instanceof ShopifyCartError
                ? err.message
                : '3er-Pack konnte nicht in den Warenkorb gelegt werden.';
            errorBox.hidden = false;
          }
        }
      }
    }) as EventListener);
  }

  private bindWheelAndKeys() {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    let targetY = window.scrollY;
    let currentY = window.scrollY;
    let gliding = false;
    let lastT = performance.now();

    const glideTick = () => {
      if (this.destroyed) return;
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
      this.glideRaf = requestAnimationFrame(glideTick);
    };

    const handBack = () => {
      if (gliding) {
        cancelAnimationFrame(this.glideRaf);
        gliding = false;
      }
      currentY = window.scrollY;
      targetY = window.scrollY;
    };

    this.addWinListener(
      'wheel',
      (e) => {
        if (
          !this.anim.entered ||
          this.reducedMotion ||
          this.payload.designMode ||
          isTouch ||
          this.modalOpen ||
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
          this.glideRaf = requestAnimationFrame(glideTick);
        }
        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight
        );
        targetY = clamp(targetY + e.deltaY, 0, maxScroll);
      },
      { passive: false }
    );

    this.addWinListener('pointerdown', handBack, { passive: true });
    this.addWinListener('keydown', (e) => {
      handBack();
      if (!this.anim.entered || this.modalOpen || this.payload.blends.length <= 1) return;
      const heroRect = this.heroEl?.getBoundingClientRect();
      if (!heroRect || heroRect.bottom < window.innerHeight * 0.5) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.goToSlot(this.anim.target + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.goToSlot(this.anim.target - 1);
      }
    });
  }

  private bindModalStateListener() {
    const onModal = (ev: Event) => {
      const detail = (ev as CustomEvent<{ open: boolean }>).detail;
      this.modalOpen = Boolean(detail?.open);
    };
    window.addEventListener('gusto:modal-change', onModal);
    this.cleanups.push(() => window.removeEventListener('gusto:modal-change', onModal));
  }

  private startLoop() {
    const frame = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const mobile = vw < 820;
      const nBlends = this.payload.blends.length;

      if (document.visibilityState === 'hidden') {
        this.frameHandle = this.stage
          ? this.stage.afterDraw(frame)
          : requestAnimationFrame(frame);
        return;
      }

      if (
        nBlends > 1 &&
        this.anim.entered &&
        this.autoplay &&
        !this.anim.dragging &&
        !this.anim.slide &&
        !this.reducedMotion &&
        !this.modalOpen &&
        now - this.anim.lastInteraction >= 3200
      ) {
        const heroRect = this.heroEl?.getBoundingClientRect();
        if (heroRect && heroRect.bottom >= vh * 0.6) {
          this.goToSlot(this.anim.target + 1);
        }
      }

      if (this.anim.slide) {
        const rawT = clamp((now - this.anim.slide.start) / this.anim.slide.dur, 0, 1);
        const eased = this.anim.slide.entrance ? entranceEase(rawT) : glideEase(rawT);
        this.anim.pos = lerp(this.anim.slide.from, this.anim.slide.to, eased);
        if (!this.anim.slide.swapped && rawT >= 0.12) {
          this.anim.slide.swapped = true;
          this.commitRecipeChange(this.anim.slide.to, this.anim.slide.dir, false);
        }
        if (rawT >= 1) {
          this.anim.pos = this.anim.slide.to;
          if (!this.anim.slide.swapped) {
            this.commitRecipeChange(this.anim.slide.to, this.anim.slide.dir, false);
          }
          this.anim.slide = null;
        }
      }

      const heroHeight = this.heroEl?.offsetHeight || vh;
      const uHero = mobile
        ? Math.min(vw / 560, heroHeight / 980)
        : Math.min(vw / 1440, vh / 900);
      const cx = vw / 2;
      const cy = mobile ? heroHeight * 0.4 : heroHeight / 2 - 78 * uHero;
      const spreadX = mobile ? 1.02 : 1;

      if (this.anim.reveal && this.revealEl) {
        const t = clamp((now - this.anim.reveal.start) / this.anim.reveal.dur, 0, 1);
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
        this.revealEl.style.maskImage = mask;
        this.revealEl.style.webkitMaskImage = mask;

        if (t >= 1) {
          document.documentElement.style.setProperty('--flav', this.anim.reveal.color);
          this.revealEl.style.setProperty('--rv', 'transparent');
          this.revealEl.style.maskImage = '';
          this.revealEl.style.webkitMaskImage = '';
          this.anim.reveal = null;
        }
      }

      let q = 0;
      let insideTop = vh * 2;
      let shopTop = vh * 4;

      if (this.insideEl) {
        const inRect = this.insideEl.getBoundingClientRect();
        insideTop = inRect.top;
        const prog = computeSection2Progress(inRect.top, inRect.height, vh);
        q = prog.q;

        if (this.anim.flip.lastStep !== prog.step) {
          this.anim.flip.lastStep = prog.step;
          this.insideStep = prog.step;
          this.insideEl.setAttribute('data-step', String(prog.step));
          const activeName = this.payload.blends[this.activeIndex]?.name || '';
          this.updateInsideStepUI(prog.step, activeName, true);

          const toAngle = STEP_FLIP_ANGLES[prog.step] ?? 0;
          if (this.reducedMotion) {
            this.anim.flip.currentAngle = toAngle;
            this.anim.flip.active = false;
          } else {
            const halfTurns = clamp(
              Math.abs(toAngle - this.anim.flip.currentAngle) / 180,
              0.4,
              2
            );
            this.anim.flip.fromAngle = this.anim.flip.currentAngle;
            this.anim.flip.toAngle = toAngle;
            this.anim.flip.start = now;
            this.anim.flip.dur = 720 * halfTurns;
            this.anim.flip.active = true;
          }
        }

        if (this.anim.flip.active) {
          const ft = clamp(
            (now - this.anim.flip.start) / Math.max(1, this.anim.flip.dur),
            0,
            1
          );
          this.anim.flip.currentAngle = lerp(
            this.anim.flip.fromAngle,
            this.anim.flip.toAngle,
            sineEaseInOut(ft)
          );
          if (ft >= 1) this.anim.flip.active = false;
        }

        if (this.inFrontEl) {
          const intersects = inRect.bottom > 0 && inRect.top < vh;
          this.inFrontEl.style.visibility = intersects ? 'visible' : 'hidden';
          if (intersects) {
            const pinY = computePinY(inRect.top, inRect.bottom, vh);
            this.inFrontEl.style.transform = `translate3d(0, ${pinY}px, 0)`;
          }
        }

        const scaleK = mobile
          ? Math.min(vw / 390, vh / 780)
          : Math.min(vw / 1440, vh / 900);
        const frameTransform = `translate(-50%, -50%) scale(${scaleK})`;
        if (this.backFrameEl) this.backFrameEl.style.transform = frameTransform;
        if (this.frontFrameEl) this.frontFrameEl.style.transform = frameTransform;

        if (this.inDarkEl) {
          this.inDarkEl.style.opacity = String(clamp(3.5 * q, 0, 1) * 0.42);
        }
        if (this.inFrontContentEl) {
          this.inFrontContentEl.style.opacity = String(1 - clamp(4 * q, 0, 1));
        }

        if (this.stormImgs.length > 0 && this.bitUrls.length > 0) {
          const activeBit = this.payload.blends[this.activeIndex]?.bitIndex ?? 0;
          const seeds = createStormSeeds(activeBit, this.stormImgs.length, this.bitUrls.length);
          for (let i = 0; i < this.stormImgs.length; i++) {
            const el = this.stormImgs[i];
            if (this.reducedMotion || q <= 0 || q >= 1) {
              el.style.opacity = '0';
              continue;
            }
            const piece = computeStormPiece(seeds[i], q, vw, vh);
            if (!piece.visible) {
              el.style.opacity = '0';
              continue;
            }
            el.style.width = `${piece.sizePx}px`;
            el.style.height = `${piece.sizePx}px`;
            el.style.opacity = piece.opacity.toFixed(3);
            el.style.transform = `translate3d(${piece.x - piece.sizePx / 2}px, ${
              piece.y - piece.sizePx / 2
            }px, 0) scale(${piece.scale.toFixed(3)}) rotate(${piece.rotDeg.toFixed(1)}deg)`;
          }
        }
      }

      if (this.shopEl) {
        shopTop = this.shopEl.getBoundingClientRect().top;
      }

      if (this.navEl) {
        const thresholdY = vh * 0.35;
        let nextSection = 'flavors';
        const insideRectTop = this.insideEl?.getBoundingClientRect().top ?? vh * 2;
        const shopRectTop = this.shopEl?.getBoundingClientRect().top ?? vh * 3;
        const rangeRectTop = this.rangeEl?.getBoundingClientRect().top ?? vh * 4;
        if (insideRectTop <= thresholdY) nextSection = 'inside';
        if (shopRectTop <= thresholdY) nextSection = 'shop';
        if (rangeRectTop <= thresholdY) nextSection = 'range';

        this.navEl.classList.toggle('light', shopRectTop <= 60 && rangeRectTop > 60);
        this.navEl.classList.toggle('dark', rangeRectTop <= 60);

        const activeNavBtn = this.navEl.querySelector<HTMLElement>(
          `[data-nav-target="${nextSection}"]`
        );
        const thumb = this.navEl.querySelector<HTMLElement>('.nav-pill-thumb');
        this.navEl.querySelectorAll<HTMLElement>('.nav-pill-btn').forEach((b) => {
          const isAct = b.dataset.navTarget === nextSection;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-selected', String(isAct));
        });
        if (activeNavBtn && thumb) {
          thumb.style.left = `${activeNavBtn.offsetLeft}px`;
          thumb.style.width = `${activeNavBtn.offsetWidth}px`;
        }
      }

      if (this.stage && !this.webglFailed) {
        if (nBlends === 0) {
          this.stage.updateFrame([], -1, {
            x: 0,
            y: 0,
            h: 0,
            rz: 0,
            ry: 0,
            rx: 0,
            z: 0,
            op: 0,
            sx: 1,
            sy: 1,
            shadow: 0,
          });
        } else {
          const jT = Math.round(this.anim.target);
          const stateA = computeArcPackState(
            jT - this.anim.pos,
            cx,
            cy,
            uHero,
            spreadX,
            now,
            jT,
            this.reducedMotion
          );

          let stateB: PackState = { ...stateA };
          if (this.inBarEl) {
            const br = this.inBarEl.getBoundingClientRect();
            const bobY = this.reducedMotion ? 0 : Math.sin((now / 2600) * Math.PI * 2) * 6;
            const stormRot = this.reducedMotion ? 0 : 720 * q;
            stateB = {
              x: br.left + br.width / 2,
              y: br.top + br.height / 2 + bobY,
              h: br.height,
              rz: 14,
              ry: this.anim.flip.currentAngle + stormRot,
              rx: 0,
              z: 0,
              op: 1,
              sx: 1,
              sy: 1,
              shadow: 1,
            };
          }

          let stateC: PackState = { ...stateB };
          const livePk = this.pkEls[this.activeIndex];
          if (livePk) {
            const pr = livePk.getBoundingClientRect();
            const nearestTurn = Math.round(stateB.ry / 360) * 360;
            const tiltOnLive = this.anim.cardHover.idx === this.activeIndex;
            const tx = tiltOnLive ? this.anim.cardHover.tx : 0;
            const ty = tiltOnLive ? this.anim.cardHover.ty : 0;

            let sx = 1;
            let sy = 1;
            if (this.anim.poke.active) {
              const pt = clamp((now - this.anim.poke.start) / 500, 0, 1);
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
              if (pt >= 1) this.anim.poke.active = false;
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

          const arcSlots = getHeroArcPoolSlots(
            this.anim.pos,
            this.anim.target,
            nBlends,
            { isEntrance: Boolean(this.anim.slide?.entrance) }
          );

          if (!this.insideEl && !this.shopEl) {
            const poolStates = arcSlots.map((slot) => {
              const st = computeArcPackState(
                slot.j - this.anim.pos,
                cx,
                cy,
                uHero,
                spreadX,
                now,
                slot.j,
                this.reducedMotion
              );
              st.op *= slot.edgeOpacity;
              return {
                recipeIndex: slot.recipeIndex,
                deltaK: slot.deltaK,
                state: st,
              };
            });
            this.stage.updateFrame(poolStates, this.activeIndex, stateA);
          } else {
            const { state: travellerState, p1, p3 } = computeTravellerState(
              stateA,
              stateB,
              stateC,
              this.insideEl ? insideTop : shopTop,
              this.shopEl ? shopTop : vh * 4,
              vh
            );

            if (
              mobile &&
              p3 > 0 &&
              !this.anim.mobileCardsCentered &&
              this.cardsStripEl &&
              livePk
            ) {
              this.anim.mobileCardsCentered = true;
              livePk.closest('.card')?.scrollIntoView({
                behavior: this.reducedMotion ? 'auto' : 'smooth',
                inline: 'center',
                block: 'nearest',
              });
            }

            const otherHeroFade = 1 - clamp(1.6 * p1, 0, 1);
            const poolStates = arcSlots.map((slot) => {
              const st = computeArcPackState(
                slot.j - this.anim.pos,
                cx,
                cy,
                uHero,
                spreadX,
                now,
                slot.j,
                this.reducedMotion
              );
              st.op *= slot.edgeOpacity * otherHeroFade;
              return {
                recipeIndex: slot.recipeIndex,
                deltaK: slot.deltaK,
                state: st,
              };
            });
            this.stage.updateFrame(poolStates, this.activeIndex, travellerState);
          }
        }
      }

      this.frameHandle = this.stage
        ? this.stage.afterDraw(frame)
        : requestAnimationFrame(frame);
    };

    this.frameHandle = this.stage
      ? this.stage.afterDraw(frame)
      : requestAnimationFrame(frame);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frameHandle);
    clearTimeout(this.frameHandle);
    cancelAnimationFrame(this.glideRaf);
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    this.clearSectionBindings();
    this.observers.forEach((o) => o.disconnect());
    this.observers = [];
    this.runningAnims.forEach((a) => a.cancel());
    this.runningAnims = [];
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
    this.textureQueue = [];
    this.queuedOrDoneKeys.clear();
    this.stage?.dispose();
    this.stage = null;
    document.body.classList.remove('locked', 'dragging');
  }
}

let activeController: GustoExperienceController | null = null;

function isHeroSectionElement(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.matches('[data-gusto-3d-root]') || Boolean(el.querySelector('[data-gusto-3d-root]'))) {
    return true;
  }
  const heroRoot = document.querySelector('[data-gusto-3d-root]');
  return Boolean(heroRoot && el.contains(heroRoot));
}

function bootExperience() {
  if (activeController) {
    activeController.destroy();
    activeController = null;
  }

  const dataEl = document.getElementById('gusto-experience-data');
  const rootEl = document.querySelector('[data-gusto-3d-root]');
  if (!dataEl || !rootEl) return;

  try {
    const payload = JSON.parse(dataEl.textContent || '{}') as ExperiencePayload;
    activeController = new GustoExperienceController(payload);
    activeController.init();
  } catch (err) {
    console.error('Failed to boot Gusto 3D experience:', err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootExperience);
} else {
  bootExperience();
}

document.addEventListener('shopify:section:unload', (e) => {
  const target = e.target as HTMLElement | null;
  if (isHeroSectionElement(target)) {
    if (activeController) {
      activeController.destroy();
      activeController = null;
    }
    return;
  }

  requestAnimationFrame(() => {
    if (!document.querySelector('[data-gusto-3d-root]')) {
      if (activeController) {
        activeController.destroy();
        activeController = null;
      }
      return;
    }
    activeController?.refreshSections();
  });
});

document.addEventListener('shopify:section:load', (e) => {
  const target = e.target as HTMLElement | null;
  if (isHeroSectionElement(target) || !activeController) {
    clearProcessedAssetsCache();
    bootExperience();
  } else {
    activeController.refreshSections();
  }
});

document.addEventListener('shopify:section:reorder', () => {
  activeController?.refreshSections();
});

document.addEventListener('shopify:block:select', (e) => {
  const target = e.target as HTMLElement | null;
  const idxAttr = target?.dataset?.blendIndex;
  if (idxAttr !== undefined && activeController) {
    activeController.goToSlot(Number(idxAttr));
  }
});
