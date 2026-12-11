import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BlendDisplayMode,
  POUCH_ASPECT,
  ProcessedAssets,
  ProcessedBlendAsset,
} from './assetProcessor';
import { PackState, clamp } from './math';
import { computePouchZ } from './packGeometry';

interface PackMeshBundle {
  group: THREE.Group;
  frontMat: THREE.MeshPhysicalMaterial;
  backMat: THREE.MeshPhysicalMaterial;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  frontMesh: THREE.Mesh;
  backMesh: THREE.Mesh;
  recipeIndex: number;
  slotDeltaK: number;
  mode: BlendDisplayMode;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function reverseWinding(geo: THREE.PlaneGeometry) {
  const index = geo.getIndex();
  if (index) {
    const arr = index.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  }
}

function buildPouchGeometries(): {
  frontGeo: THREE.PlaneGeometry;
  backGeo: THREE.PlaneGeometry;
} {
  const segX = 30;
  const segY = 64;
  const frontGeo = new THREE.PlaneGeometry(1, POUCH_ASPECT, segX, segY);
  const fPos = frontGeo.attributes.position;
  const fUv = frontGeo.attributes.uv;

  for (let i = 0; i < fPos.count; i++) {
    const u = fUv.getX(i);
    const v = fUv.getY(i);
    fPos.setZ(i, computePouchZ(u, v));
  }
  frontGeo.computeVertexNormals();

  const backGeo = new THREE.PlaneGeometry(1, POUCH_ASPECT, segX, segY);
  const bPos = backGeo.attributes.position;
  const bUv = backGeo.attributes.uv;

  for (let i = 0; i < bPos.count; i++) {
    const u = bUv.getX(i);
    const v = bUv.getY(i);
    bPos.setZ(i, -computePouchZ(u, v));
    bUv.setX(i, 1 - u);
  }

  reverseWinding(backGeo);
  backGeo.computeVertexNormals();

  return { frontGeo, backGeo };
}

function buildFlatGeometries(): {
  frontGeo: THREE.PlaneGeometry;
  backGeo: THREE.PlaneGeometry;
} {
  const frontGeo = new THREE.PlaneGeometry(1, POUCH_ASPECT, 1, 1);
  const fPos = frontGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    fPos.setZ(i, 0.006);
  }
  frontGeo.computeVertexNormals();

  const backGeo = new THREE.PlaneGeometry(1, POUCH_ASPECT, 1, 1);
  const bPos = backGeo.attributes.position;
  const bUv = backGeo.attributes.uv;
  for (let i = 0; i < bPos.count; i++) {
    bPos.setZ(i, -0.006);
    bUv.setX(i, 1 - bUv.getX(i));
  }
  reverseWinding(backGeo);
  backGeo.computeVertexNormals();

  return { frontGeo, backGeo };
}

function buildShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 2, 0, 0);
  const g = ctx.createRadialGradient(64, 88, 4, 64, 88, 40);
  g.addColorStop(0, 'rgba(30, 18, 40, 0.55)');
  g.addColorStop(1, 'rgba(30, 18, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPlaceholderTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = Math.round(128 * POUCH_ASPECT);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(10, 10, c.width - 20, c.height - 20);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ThreePackStage {
  readonly canvas: HTMLCanvasElement;
  readonly isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private pouchFrontGeo: THREE.PlaneGeometry;
  private pouchBackGeo: THREE.PlaneGeometry;
  private flatFrontGeo: THREE.PlaneGeometry;
  private flatBackGeo: THREE.PlaneGeometry;
  private shadowGeo: THREE.PlaneGeometry;
  private shadowTex: THREE.CanvasTexture;
  private fallbackTex: THREE.CanvasTexture;
  private frontTextures: Array<THREE.CanvasTexture | null> = [];
  private backTextures: Array<THREE.CanvasTexture | null> = [];
  private displayModes: BlendDisplayMode[] = [];
  private pool: PackMeshBundle[] = [];
  private traveller: PackMeshBundle;
  private raycaster = new THREE.Raycaster();
  private pointerVec = new THREE.Vector2();
  private vw = 1440;
  private vh = 900;
  private disposed = false;
  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLostCb?.();
  };

  private handleContextRestored = () => {
    this.onContextRestoredCb?.();
  };

  constructor(
    canvas: HTMLCanvasElement,
    options: { onContextLost?: () => void; onContextRestored?: () => void } = {}
  ) {
    this.canvas = canvas;
    this.onContextLostCb = options.onContextLost;
    this.onContextRestoredCb = options.onContextRestored;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 10, 10000);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const amb = new THREE.AmbientLight(0xffffff, 0.44);
    const key = new THREE.DirectionalLight(0xffffff, 0.65);
    key.position.set(-0.6, 0.9, 1.4);
    this.scene.add(amb, key);

    const pouchGeos = buildPouchGeometries();
    this.pouchFrontGeo = pouchGeos.frontGeo;
    this.pouchBackGeo = pouchGeos.backGeo;

    const flatGeos = buildFlatGeometries();
    this.flatFrontGeo = flatGeos.frontGeo;
    this.flatBackGeo = flatGeos.backGeo;

    this.shadowGeo = new THREE.PlaneGeometry(1.25, 1.04 * POUCH_ASPECT);
    this.shadowTex = buildShadowTexture();
    this.fallbackTex = buildPlaceholderTexture();

    // Up to 11 arc pool packs + 1 dedicated traveller pack
    for (let i = 0; i < 11; i++) {
      const b = this.createBundle();
      this.pool.push(b);
      this.scene.add(b.group, b.shadowMesh);
    }
    this.traveller = this.createBundle();
    this.scene.add(this.traveller.group, this.traveller.shadowMesh);

    this.resize(window.innerWidth, window.innerHeight);
  }

  private createBundle(): PackMeshBundle {
    const frontMat = new THREE.MeshPhysicalMaterial({
      transparent: true,
      alphaTest: 0.5,
      roughness: 0.58,
      metalness: 0,
      clearcoat: 0.25,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.22,
    });
    const backMat = new THREE.MeshPhysicalMaterial({
      transparent: true,
      alphaTest: 0.5,
      roughness: 0.58,
      metalness: 0,
      clearcoat: 0.25,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.22,
    });

    const frontMesh = new THREE.Mesh(this.pouchFrontGeo, frontMat);
    const backMesh = new THREE.Mesh(this.pouchBackGeo, backMat);
    const group = new THREE.Group();
    group.rotation.order = 'ZYX';
    group.add(frontMesh, backMesh);
    group.visible = false;

    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    const shadowMesh = new THREE.Mesh(this.shadowGeo, shadowMat);
    shadowMesh.renderOrder = -1;
    shadowMesh.visible = false;

    return {
      group,
      frontMat,
      backMat,
      shadowMesh,
      shadowMat,
      frontMesh,
      backMesh,
      recipeIndex: 0,
      slotDeltaK: 0,
      mode: 'pouch',
    };
  }

  initSlots(count: number, modes: BlendDisplayMode[] = []) {
    this.frontTextures.forEach((t) => t?.dispose());
    this.backTextures.forEach((t) => t?.dispose());
    this.frontTextures = Array.from({ length: count }, () => null);
    this.backTextures = Array.from({ length: count }, () => null);
    this.displayModes = Array.from({ length: count }, (_, i) =>
      modes[i] === 'flat' ? 'flat' : 'pouch'
    );
  }

  setBlendAsset(index: number, asset: ProcessedBlendAsset) {
    if (this.disposed || index < 0) return;
    if (index >= this.frontTextures.length) {
      const prevLen = this.frontTextures.length;
      for (let i = prevLen; i <= index; i++) {
        this.frontTextures.push(null);
        this.backTextures.push(null);
        this.displayModes.push('pouch');
      }
    }

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 4);
    this.frontTextures[index]?.dispose();
    this.backTextures[index]?.dispose();

    const fTex = new THREE.CanvasTexture(asset.frontCanvas);
    fTex.colorSpace = THREE.SRGBColorSpace;
    fTex.anisotropy = maxAniso;

    const bTex = new THREE.CanvasTexture(asset.backCanvas);
    bTex.colorSpace = THREE.SRGBColorSpace;
    bTex.anisotropy = maxAniso;

    this.frontTextures[index] = fTex;
    this.backTextures[index] = bTex;
    this.displayModes[index] = asset.displayMode === 'flat' ? 'flat' : 'pouch';
  }

  setAssets(assets: ProcessedAssets) {
    this.initSlots(
      assets.blends.length,
      assets.blends.map((b) => b.displayMode || 'pouch')
    );
    assets.blends.forEach((b, i) => {
      this.setBlendAsset(i, b);
    });
  }

  resize(vw: number, vh: number) {
    this.vw = Math.max(1, vw);
    this.vh = Math.max(1, vh);

    const d = clamp(1500 * Math.min(this.vw / 1440, this.vh / 900), 1000, 2200);
    const fov = (2 * Math.atan(this.vh / 2 / d) * 180) / Math.PI;
    this.camera.fov = fov;
    this.camera.aspect = this.vw / this.vh;
    this.camera.near = 10;
    this.camera.far = 4 * d;
    this.camera.position.set(0, 0, d);
    this.camera.updateProjectionMatrix();

    const maxDpr = this.isSoftwareGl ? 1 : this.vw < 820 ? 1.75 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(this.vw, this.vh, false);
  }

  private applyState(
    bundle: PackMeshBundle,
    recipeIdx: number,
    state: PackState,
    slotDeltaK: number
  ) {
    bundle.recipeIndex = recipeIdx;
    bundle.slotDeltaK = slotDeltaK;

    if (
      state.op <= 0.01 ||
      recipeIdx < 0 ||
      recipeIdx >= this.frontTextures.length
    ) {
      bundle.group.visible = false;
      bundle.shadowMesh.visible = false;
      return;
    }

    const mode: BlendDisplayMode =
      this.displayModes[recipeIdx] === 'flat' ? 'flat' : 'pouch';
    if (bundle.mode !== mode) {
      bundle.mode = mode;
      if (mode === 'flat') {
        bundle.frontMesh.geometry = this.flatFrontGeo;
        bundle.backMesh.geometry = this.flatBackGeo;
        bundle.frontMat.clearcoat = 0.08;
        bundle.backMat.clearcoat = 0.08;
      } else {
        bundle.frontMesh.geometry = this.pouchFrontGeo;
        bundle.backMesh.geometry = this.pouchBackGeo;
        bundle.frontMat.clearcoat = 0.25;
        bundle.backMat.clearcoat = 0.25;
      }
    }

    const fTex = this.frontTextures[recipeIdx] || this.fallbackTex;
    const bTex = this.backTextures[recipeIdx] || this.fallbackTex;
    if (bundle.frontMat.map !== fTex) {
      bundle.frontMat.map = fTex;
      bundle.frontMat.needsUpdate = true;
    }
    if (bundle.backMat.map !== bTex) {
      bundle.backMat.map = bTex;
      bundle.backMat.needsUpdate = true;
    }

    const isPlaceholder = !this.frontTextures[recipeIdx];
    const effectiveOp = isPlaceholder ? state.op * 0.45 : state.op;
    bundle.frontMat.opacity = effectiveOp;
    bundle.backMat.opacity = effectiveOp;

    const unitScale = state.h / POUCH_ASPECT;
    const gx = state.x - this.vw / 2;
    const gy = this.vh / 2 - state.y;

    bundle.group.visible = true;
    bundle.group.position.set(gx, gy, state.z);
    bundle.group.scale.set(unitScale * state.sx, unitScale * state.sy, unitScale);
    bundle.group.rotation.set(
      (state.rx * Math.PI) / 180,
      (state.ry * Math.PI) / 180,
      (-state.rz * Math.PI) / 180
    );

    const shadowOp = 0.5 * effectiveOp * state.shadow;
    if (shadowOp > 0.01) {
      const ryRad = (state.ry * Math.PI) / 180;
      const sxShadow = Math.max(0.3, Math.abs(Math.cos(ryRad)));
      bundle.shadowMesh.visible = true;
      bundle.shadowMesh.position.set(
        gx,
        gy - 0.32 * state.h,
        state.z - 0.32 * state.h
      );
      bundle.shadowMesh.rotation.set(0, 0, (-state.rz * Math.PI) / 180);
      bundle.shadowMesh.scale.set(
        unitScale * sxShadow * state.sx,
        unitScale * state.sy,
        1
      );
      bundle.shadowMat.opacity = shadowOp;
    } else {
      bundle.shadowMesh.visible = false;
    }
  }

  updateFrame(
    poolStates: Array<{ recipeIndex: number; deltaK: number; state: PackState }>,
    travellerRecipe: number,
    travellerState: PackState
  ) {
    if (this.disposed) return;

    for (let i = 0; i < this.pool.length; i++) {
      const item = poolStates[i];
      if (item) {
        this.applyState(this.pool[i], item.recipeIndex, item.state, item.deltaK);
      } else {
        this.pool[i].group.visible = false;
        this.pool[i].shadowMesh.visible = false;
      }
    }

    this.applyState(this.traveller, travellerRecipe, travellerState, 0);
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Raycast against visible hero pool packs + traveller pack.
   * Returns slot delta k (0 for centre pack, or integer offset k).
   */
  pickSlotDelta(clientX: number, clientY: number): number | null {
    this.pointerVec.x = (clientX / this.vw) * 2 - 1;
    this.pointerVec.y = -(clientY / this.vh) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerVec, this.camera);

    const meshes: THREE.Object3D[] = [];
    const owner = new Map<THREE.Object3D, number>();

    for (const b of this.pool) {
      if (b.group.visible) {
        meshes.push(b.frontMesh, b.backMesh);
        owner.set(b.frontMesh, b.slotDeltaK);
        owner.set(b.backMesh, b.slotDeltaK);
      }
    }
    if (this.traveller.group.visible) {
      meshes.push(this.traveller.frontMesh, this.traveller.backMesh);
      owner.set(this.traveller.frontMesh, 0);
      owner.set(this.traveller.backMesh, 0);
    }

    if (meshes.length === 0) return null;
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const delta = owner.get(hits[0].object);
    return delta !== undefined ? delta : null;
  }

  afterDraw(cb: () => void): number {
    if (!this.isSoftwareGl) {
      return requestAnimationFrame(cb);
    }
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            window.setTimeout(cb, 75);
          }
        };
        return window.setTimeout(poll, 6);
      }
    } catch {
      // Fallback below
    }
    return window.setTimeout(cb, 80);
  }

  dispose() {
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.pouchFrontGeo.dispose();
    this.pouchBackGeo.dispose();
    this.flatFrontGeo.dispose();
    this.flatBackGeo.dispose();
    this.shadowGeo.dispose();
    this.shadowTex.dispose();
    this.fallbackTex.dispose();
    this.envRT.dispose();
    this.frontTextures.forEach((t) => t?.dispose());
    this.backTextures.forEach((t) => t?.dispose());
    for (const b of [...this.pool, this.traveller]) {
      b.frontMat.dispose();
      b.backMat.dispose();
      b.shadowMat.dispose();
    }
    this.renderer.dispose();
  }
}
