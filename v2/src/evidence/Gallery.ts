import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearMipmapLinearFilter,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { CardSet, Painter, type Card } from './CardRenderer';
import { PAPER_VERT, paperFrag, sheet } from './looks';
import SheetMotion from './SheetMotion';
import { PAPER } from './layout';
import { clamp01, easeInOut, easeOut } from '../utils/motion';
import type { Poster } from '../content/posters';

/**
 * La galerie des posters : un nuage sphérique de posters flottant sur la page blanche, qui tourne
 * lentement (glisser, molette). Au clic, le poster choisi sort du nuage, vient au premier plan et
 * s'anime (sa lave bouge, il penche vers la souris) ; le nuage pâlit derrière.
 *
 * Tout tient dans un seul contexte WebGL et, pour le nuage, un seul dessin : les posters sont peints
 * une fois chacun dans un atlas (une grande texture), un par image, après l'arrivée de la page.
 */

const ASPECT = 63 / 88; // les proportions des cartes du v1 (≈ un poster 50 × 70)
const FOV = 30;
const CAMERA_Z = 5;
/** rayon du nuage et hauteur moyenne d'un poster, en unités de la scène */
const RADIUS = 0.85;
const POSTER = 0.21;
/** l'atlas : posters de TILE_W px de large, séparés d'une marge (pour que les mipmaps ne débordent pas) */
const COLS = 10;
const TILE_W = 288;
const TILE_H = Math.round(TILE_W / ASPECT);
const GUTTER = 8;
/** ouverture d'un poster : durée en secondes, distance à la caméra */
const OPEN_TIME = 1.1;
const OPEN_DEPTH = 2.4;
/** l'arrivée : les posters se rassemblent depuis le lointain */
const GATHER_TIME = 2.2;
const GATHER_SPREAD = 1.2;
/** tant qu'on garde le bouton enfoncé sur le nuage, la caméra s'approche (resserre son champ de cette fraction) ; au lâcher, elle recule */
const PRESS_ZOOM = 0.12;
/** le ressort de ce zoom : raideur (plus haut = plus vif ; 160 : posé en ~0,3 s), amorti juste ce qu'il faut, sans rebond */
const PRESS_STIFFNESS = 160;

/** hasard déterministe : le même nuage à chaque visite */
function random(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const cloudVert = /* glsl */ `
  attribute vec4 aPos;   // centre (xyz) et hauteur (w) du poster
  attribute float aHover; // survolé (0 → 1) : il ondule comme une feuille volante
  attribute vec2 aTile;  // coin du poster dans l'atlas (uv)
  attribute float aDev;  // développé (0 = papier vierge, 1 = peint)
  attribute float aFade; // écarté par le filtre
  uniform vec2 uTile;
  uniform float uAspect;
  uniform float uTime;
  varying vec2 vUv, vLocal;
  varying float vDev, vFade, vFog, vShade;
  // survolé, le poster ondule doucement : une petite vague qui descend la feuille (la traction par le haut,
  // elle, est réservée au poster ouvert)
  ${sheet(`return (.16*exp(-2.*u) + .04)*sin(uTime*1.3 - u*4.2);`)}
  void main(){
    vec4 center = modelViewMatrix * vec4(aPos.xyz, 1.);
    vec2 uv = position.xy + .5;
    // à plat s'il n'est pas survolé (aucun calcul) ; survolé, la vague part du milieu du haut
    vec2 p = vec2(position.x*uAspect, position.y);
    vec4 b = aHover > .001 ? sheetBend(p, uAspect, 0., aHover) : vec4(p, 0., 0.);
    vShade = aHover > .001 ? sheetLight(b.w, vec2(0., -1.), vec2(0.)) : 0.;
    // toujours face à la caméra
    vec4 mv = center + vec4(b.xyz * aPos.w, 0.);
    gl_Position = projectionMatrix * mv;
    vUv = aTile + uv * uTile;
    vLocal = uv;
    vDev = aDev;
    vFade = aFade;
    // les posters du fond se fondent un peu dans le blanc : la profondeur se lit sans ombre
    vFog = smoothstep(${(CAMERA_Z - RADIUS).toFixed(2)}, ${(CAMERA_Z + RADIUS).toFixed(2)}, -center.z);
  }`;

const cloudFrag = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uDim;
  varying vec2 vUv, vLocal;
  varying float vDev, vFade, vFog, vShade;
  void main(){
    vec3 paper = vec3(${PAPER.map((c) => (c / 255).toFixed(4)).join(', ')}); // le papier vierge, avant impression
    vec3 col = mix(paper, texture2D(uAtlas, vUv).rgb, vDev);
    // un bord à peine plus sombre : la feuille se détache du fond blanc
    col *= 1. - .1*smoothstep(.47, .5, max(abs(vLocal.x - .5), abs(vLocal.y - .5)));
    col *= 1. + vShade*.3;            // la lumière glisse sur les vagues du poster survolé
    col += max(vShade, 0.)*.05;
    float white = max(max(vFog * .42, vFade * .9), uDim);
    gl_FragColor = vec4(mix(col, vec3(1.), white), 1.);
  }`;

interface Item {
  poster: Poster;
  /** place dans le nuage (avant rotation) */
  home: Vector3;
  /** d'où il arrive */
  from: Vector3;
  delay: number;
  size: number;
  /** grossissement au survol, écart par le filtre (lissés) */
  hover: number;
  fade: number;
  dev: number;
  painted: boolean;
  /** position actuelle à l'écran (pour le survol et le clic) */
  screen: Vector3;
  pixels: number;
}

export interface GalleryEvents {
  /** survol d'un poster (null : plus rien sous la souris) */
  hover(poster: Poster | null, x: number, y: number): void;
  /** un poster s'ouvre (au clic, ou demandé par la page) */
  open(poster: Poster): void;
  /** le poster ouvert a fini d'arriver au premier plan */
  opened(poster: Poster): void;
  /** retour au nuage */
  close(): void;
}

export class Gallery {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 50);
  private readonly items: Item[];
  private readonly byNo = new Map<number, Item>();

  // le nuage : un seul dessin, chaque poster est une instance
  private readonly atlas: WebGLRenderTarget;
  private readonly cloud: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly aPos: InstancedBufferAttribute;
  private readonly aDev: InstancedBufferAttribute;
  private readonly aFade: InstancedBufferAttribute;
  private readonly aHover: InstancedBufferAttribute;
  private readonly atlasPainter: Painter;

  // le poster ouvert : peint en direct, posé devant le nuage
  private readonly livePainter: Painter;
  private readonly live: Mesh<PlaneGeometry, ShaderMaterial>;
  private liveCard: Card | null = null;
  /** le poster dont la lave est dans la texture (pour la recalculer tout de suite en changeant de poster) */
  private lavaOf: Card | null = null;
  private openItem: Item | null = null;
  private openAt = 0;
  private closing = false;
  private shownAt = 0;
  private readonly liveFrom = new Vector3();
  private liveFromSize = 0;
  /** la feuille du poster ouvert, qu'on tire par le haut : elle se plie selon sa vitesse */
  private readonly sheet = new SheetMotion();
  /** où était la feuille à l'image précédente (le haut, en profondeur ; le centre, de côté), NaN : pas encore à l'écran */
  private sheetZ = Number.NaN;
  private sheetX = 0;

  // rotation du nuage (glisser, molette, et une lente dérive)
  private yaw = 0.4;
  private pitch = -0.12;
  private yawSpeed = 0;
  private pitchSpeed = 0;
  private dragging = false;
  private moved = 0;
  /** le zoom de l'appui : 0 au repos, 1 bouton enfoncé ; et sa vitesse (un ressort : vif, sans à-coup) */
  private press = 0;
  private pressSpeed = 0;
  private readonly pointer = new Vector2(-1, -1);
  private readonly mouse = new Vector2();
  private readonly tilt = new Vector2();
  private hovered: Item | null = null;

  private filter = 0;
  private startedAt = -1;
  private paintQueue: Item[] = [];
  private painting = false;
  private compiled: Promise<unknown>;
  private last = performance.now();
  private request = 0;
  private frame = 0;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly tmp = new Vector3();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly cards: CardSet,
    /** dans l'ordre de la page : le plus récent d'abord */
    posters: Poster[],
    private readonly on: GalleryEvents,
  ) {
    // fond transparent : la page (blanche) se voit derrière le nuage, avec le nom écrit en grand
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0xffffff, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera.position.set(0, 0, CAMERA_Z);
    this.scene.add(this.camera);

    // --- la place de chaque poster : une sphère de Fibonacci, épaissie au hasard (un nuage, pas une boule)
    const n = posters.length;
    this.items = posters.map((poster, i) => {
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996323;
      const depth = RADIUS * (0.78 + 0.22 * random(i + 1));
      const home = new Vector3(Math.cos(a) * r, y * 0.92, Math.sin(a) * r).multiplyScalar(depth);
      const away = home.clone().normalize().multiplyScalar(RADIUS * (2.6 + GATHER_SPREAD * random(i + 7)));
      away.y += (random(i + 11) - 0.5) * 1.2;
      const item: Item = {
        poster,
        home,
        from: away,
        delay: random(i + 3) * 0.7,
        size: POSTER * (0.78 + 0.5 * random(i + 5)),
        hover: 0,
        fade: 0,
        dev: 0,
        painted: false,
        screen: new Vector3(),
        pixels: 0,
      };
      this.byNo.set(poster.no, item);
      return item;
    });

    // --- l'atlas : tous les posters dans une seule texture (mipmaps : nets même petits)
    const rows = Math.ceil(n / COLS);
    const cellW = TILE_W + GUTTER * 2;
    const cellH = TILE_H + GUTTER * 2;
    this.atlas = new WebGLRenderTarget(COLS * cellW, rows * cellH, {
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      anisotropy: 4,
    });
    // la lave aux proportions du cadre de l'affiche : assez fine pour le poster ouvert, légère pour les miniatures
    this.atlasPainter = new Painter(this.renderer, 320);
    this.livePainter = new Painter(this.renderer, 640);

    // assez de sommets pour que le poster survolé ondule (20 posters : quelques milliers de sommets en tout)
    const plane = new PlaneGeometry(1, 1, 10, 14);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.instanceCount = n;
    this.aPos = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
    this.aDev = new InstancedBufferAttribute(new Float32Array(n), 1);
    this.aFade = new InstancedBufferAttribute(new Float32Array(n), 1);
    this.aHover = new InstancedBufferAttribute(new Float32Array(n), 1);
    const tiles = new Float32Array(n * 2);
    this.items.forEach((_, i) => {
      tiles[i * 2] = ((i % COLS) * cellW + GUTTER) / this.atlas.width;
      tiles[i * 2 + 1] = (Math.floor(i / COLS) * cellH + GUTTER) / this.atlas.height;
    });
    for (const attribute of [this.aPos, this.aDev, this.aFade, this.aHover]) attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute('aPos', this.aPos);
    geometry.setAttribute('aTile', new InstancedBufferAttribute(tiles, 2));
    geometry.setAttribute('aDev', this.aDev);
    geometry.setAttribute('aFade', this.aFade);
    geometry.setAttribute('aHover', this.aHover);
    this.cloud = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: {
          uAtlas: { value: this.atlas.texture },
          uTile: { value: new Vector2(TILE_W / this.atlas.width, TILE_H / this.atlas.height) },
          uAspect: { value: ASPECT },
          uDim: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: cloudVert,
        fragmentShader: cloudFrag,
      }),
    );
    this.cloud.frustumCulled = false;
    this.scene.add(this.cloud);

    // le poster ouvert est une feuille de papier : assez de sommets pour qu'elle ondule et marque ses plis
    this.live = new Mesh(new PlaneGeometry(ASPECT, 1, 32, 44), this.livePainter.frontMaterial(PAPER_VERT, paperFrag));
    this.live.frustumCulled = false;
    this.live.renderOrder = 1;
    this.live.material.depthTest = false;
    // les angles de la feuille, du haut vers le bas (le tableau est relu à chaque image)
    this.live.material.uniforms.bend = { value: this.sheet.angles };
    this.live.material.uniforms.lead = { value: 0 };
    this.live.material.uniforms.sheetW = { value: ASPECT };
    this.live.scale.setScalar(0.0001);
    this.scene.add(this.live);

    // l'atlas commence blanc (sinon les posters pas encore peints liraient du noir)
    this.renderer.setRenderTarget(this.atlas);
    this.renderer.clear();
    this.renderer.setRenderTarget(null);

    this.compiled = Promise.all([
      this.atlasPainter.compile(),
      this.livePainter.compile(),
      this.renderer.compileAsync(this.scene, this.camera),
    ]).catch((error) => console.warn('Compilation des shaders en direct (repli)', error));

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.listen();
  }

  /** la page est arrivée : les posters se rassemblent, puis sont peints un par un */
  async start(): Promise<void> {
    await this.compiled;
    this.startedAt = performance.now() / 1000;
    // on peint d'abord les posters du premier plan (les plus visibles), puis les autres
    this.paintQueue = [...this.items].sort((a, b) => b.home.z - a.home.z);
    this.paint();
    this.loop();
  }

  // --------------------------------------------------------------------------- posters

  /** ouvre un poster : il sort du nuage et vient au premier plan */
  async open(no: number): Promise<void> {
    const item = this.byNo.get(no);
    if (!item || item === this.openItem) return;
    const card = await this.cards.card(item.poster);
    const previous = this.openItem;
    if (previous && !this.closing) {
      // d'un poster à l'autre : le nouveau se développe à la place de l'ancien, qui retourne au nuage
      this.liveCard?.dispose();
      this.liveCard = card;
      this.openItem = item;
      this.shownAt = performance.now() / 1000;
      this.on.open(item.poster);
      this.on.opened(item.poster);
      return;
    }
    this.liveCard?.dispose();
    this.liveCard = card;
    this.openItem = item;
    this.closing = false;
    this.shownAt = -1; // déjà peint dans l'atlas : il arrive développé
    this.openAt = performance.now() / 1000;
    this.liveFrom.copy(this.worldPosition(item, this.tmp));
    this.liveFromSize = item.size * (1 + 0.15 * item.hover);
    this.setHover(null);
    this.on.open(item.poster);
  }

  /** retour au nuage */
  close(): void {
    if (!this.openItem || this.closing) return;
    this.closing = true;
    this.openAt = performance.now() / 1000;
    this.liveFrom.copy(this.worldPosition(this.openItem, this.tmp));
    this.liveFromSize = this.openItem.size;
    this.on.close();
  }

  get isOpen(): boolean {
    return this.openItem !== null && !this.closing;
  }

  /** n'affiche que les posters d'une classe (0 : tous) */
  setFilter(tier: number): void {
    this.filter = tier;
  }

  // --------------------------------------------------------------------------- boucle

  private loop = (): void => {
    this.request = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const t = now / 1000;
    this.update(t, dt);
    this.render(t);
  };

  private update(t: number, dt: number): void {
    // rotation : élan du glisser et de la molette, qui retombe vers une lente dérive
    const drift = this.reduced || this.openItem ? 0 : 0.045;
    if (!this.dragging) {
      this.yawSpeed += (drift - this.yawSpeed) * (1 - Math.exp(-dt * 1.6));
      this.pitchSpeed *= Math.exp(-dt * 3);
      this.yaw += this.yawSpeed * dt;
      this.pitch = Math.max(-0.7, Math.min(0.7, this.pitch + this.pitchSpeed * dt));
    }
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    const cx = Math.cos(this.pitch);
    const sx = Math.sin(this.pitch);

    this.zoomCamera(dt);

    const since = this.startedAt < 0 ? 0 : t - this.startedAt;
    const opening = this.openProgress(t);
    const pos = this.aPos.array as Float32Array;
    const dev = this.aDev.array as Float32Array;
    const fade = this.aFade.array as Float32Array;
    const hover = this.aHover.array as Float32Array;
    const height = this.renderer.domElement.clientHeight;
    const perUnit = height / (2 * Math.tan((this.camera.fov * Math.PI) / 360));

    this.items.forEach((item, i) => {
      // arrivée : du lointain vers sa place
      const g = this.reduced ? 1 : easeOut(clamp01((since - item.delay) / GATHER_TIME));
      const p = this.tmp.copy(item.from).lerp(item.home, g);
      // rotation du nuage (lacet puis tangage)
      const x = p.x * cy + p.z * sy;
      let z = -p.x * sy + p.z * cy;
      const y = p.y * cx - z * sx;
      z = p.y * sx + z * cx;
      // le nuage s'écarte un peu quand un poster est ouvert
      const spread = 1 + 0.12 * opening;

      const k = 1 - Math.exp(-dt * 8);
      item.hover += ((item === this.hovered ? 1 : 0) - item.hover) * k;
      item.fade += ((this.filter && item.poster.tier !== this.filter ? 1 : 0) - item.fade) * (1 - Math.exp(-dt * 5));
      item.dev += ((item.painted ? 1 : 0) - item.dev) * (1 - Math.exp(-dt * 3));
      const hidden = item === this.openItem && !(this.closing && opening <= 0);
      const size = hidden ? 0 : item.size * (1 + 0.15 * item.hover) * (1 - 0.35 * item.fade) * Math.min(1, g * 1.4);

      pos[i * 4] = x * spread;
      pos[i * 4 + 1] = y * spread;
      pos[i * 4 + 2] = z * spread;
      pos[i * 4 + 3] = size;
      dev[i] = item.dev;
      fade[i] = item.fade;
      hover[i] = item.hover;

      // place à l'écran, pour le survol et le clic
      const depth = CAMERA_Z - z * spread;
      item.screen.set(x * spread * (perUnit / depth), y * spread * (perUnit / depth), depth);
      item.pixels = size * (perUnit / depth);
    });
    this.aPos.needsUpdate = true;
    this.aDev.needsUpdate = true;
    this.aFade.needsUpdate = true;
    this.aHover.needsUpdate = true;
    this.cloud.material.uniforms.uTime.value = t;
    // derrière le poster ouvert, le nuage n'est plus qu'une trace : la lecture reste nette
    this.cloud.material.uniforms.uDim.value = 0.94 * opening;

    // le poster ouvert penche vers la souris, comme la carte du v1
    const e = 1 - Math.exp(-dt * 6);
    this.tilt.x += (this.mouse.x * 0.35 * opening - this.tilt.x) * e;
    this.tilt.y += (-this.mouse.y * 0.25 * opening - this.tilt.y) * e;
    this.placeLive(opening, t, dt);
  }

  /**
   * Le zoom de l'appui : dès qu'on clique sur le nuage (et tant qu'on maintient), la caméra s'en approche ; au lâcher,
   * elle recule. Un ressort vif amorti sans rebond : la réponse est immédiate, et se pose sans à-coup.
   */
  private zoomCamera(dt: number): void {
    const target = this.dragging && !this.reduced ? 1 : 0;
    const k = PRESS_STIFFNESS;
    this.pressSpeed += (k * (target - this.press) - 2 * Math.sqrt(k) * this.pressSpeed) * dt;
    this.press += this.pressSpeed * dt;
    if (Math.abs(this.press) < 1e-4 && Math.abs(this.pressSpeed) < 1e-4 && target === 0) this.press = this.pressSpeed = 0;
    const fov = FOV * (1 - PRESS_ZOOM * this.press);
    if (Math.abs(fov - this.camera.fov) > 1e-5) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** 0 : dans le nuage, 1 : au premier plan */
  private openProgress(t: number): number {
    if (!this.openItem) return 0;
    const p = easeInOut(clamp01((t - this.openAt) / OPEN_TIME));
    if (!this.closing) return p;
    if (p >= 1) {
      // revenu dans le nuage
      this.openItem = null;
      this.closing = false;
      this.liveCard?.dispose();
      this.liveCard = null;
      return 0;
    }
    return 1 - p;
  }

  /** la place du poster ouvert : à gauche de la lecture (paysage) ou au-dessus (portrait) */
  private placeLive(opening: number, t: number, dt: number): void {
    if (!this.openItem || opening <= 0) {
      this.live.scale.setScalar(0.0001);
      this.sheet.reset();
      this.sheetZ = Number.NaN;
      return;
    }
    const visibleH = 2 * OPEN_DEPTH * Math.tan((FOV * Math.PI) / 360);
    const visibleW = visibleH * this.camera.aspect;
    const portrait = this.camera.aspect < 1;
    const size = portrait ? Math.min(visibleH * 0.5, (visibleW * 0.78) / ASPECT) : Math.min(visibleH * 0.8, visibleW * 0.42 / ASPECT);
    const target = this.tmp.set(
      portrait ? 0 : -visibleW * 0.2,
      portrait ? visibleH * 0.2 : -visibleH * 0.02,
      CAMERA_Z - OPEN_DEPTH,
    );
    // d'où il part : sa place dans le nuage (qui tourne encore à l'ouverture)
    const from = this.closing ? this.worldPosition(this.openItem, new Vector3()) : this.liveFrom;
    this.live.position.copy(from).lerp(target, opening);
    this.live.scale.setScalar(this.liveFromSize + (size - this.liveFromSize) * opening);
    // comme le v1 : (tangage, lacet) = (tilt.y, tilt.x) ; et la feuille flotte un peu, portée par l'air
    const float = opening * (this.reduced ? 0 : 1);
    this.live.position.y += Math.sin(t * 0.8) * 0.008 * float;
    this.live.rotation.set(this.tilt.y + Math.sin(t * 0.55) * 0.02 * float, this.tilt.x + Math.sin(t * 0.43 + 1) * 0.025 * float, Math.sin(t * 0.6) * 0.008 * float);
    this.pullSheet(dt);
    if (opening >= 1 && this.openAt > 0 && !this.closing) {
      this.openAt = -1; // une seule fois
      this.on.opened(this.openItem.poster);
    }
  }

  /**
   * On tire la feuille par un coin du haut, celui qui fait face à sa destination : sa vitesse vers la caméra (le haut de la feuille, qui avance avec elle et
   * quand elle s'incline) plie le haut, et le reste suit (voir SheetMotion). Elle vient à nous au focus, repart
   * en arrière au retour dans le nuage, et frémit quand la souris l'incline.
   */
  private pullSheet(dt: number): void {
    const { live } = this;
    // profondeur du haut de la feuille : son centre, plus le haut qui avance quand elle bascule vers nous
    const z = live.position.z + Math.sin(live.rotation.x) * live.scale.y * 0.5;
    const still = Number.isNaN(this.sheetZ) || dt <= 0 || this.reduced;
    const velocity = still ? 0 : (z - this.sheetZ) / dt;
    const sideways = still ? 0 : (live.position.x - this.sheetX) / dt;
    this.sheetZ = z;
    this.sheetX = live.position.x;
    this.sheet.update(dt, velocity, sideways);
    live.material.uniforms.lead.value = this.sheet.lead;
  }

  /** position du poster dans la scène, nuage tourné */
  private worldPosition(item: Item, out: Vector3): Vector3 {
    const i = this.items.indexOf(item);
    const pos = this.aPos.array as Float32Array;
    return out.set(pos[i * 4], pos[i * 4 + 1], pos[i * 4 + 2]);
  }

  private render(t: number): void {
    const { renderer } = this;
    if (this.liveCard && this.openItem) {
      // le poster ouvert est peint en direct : sa lave bouge, ses reflets suivent la souris.
      // La lave (le plus coûteux) dérive très lentement : une image sur deux suffit, la feuille et ses reflets
      // sont rendus à chaque image
      const reveal = this.shownAt < 0 ? 1 : Math.min(1, (t - this.shownAt) / 1.8);
      if (this.frame++ % 2 === 0 || this.liveCard !== this.lavaOf) {
        this.livePainter.renderLava(this.liveCard, t, this.tilt);
        this.lavaOf = this.liveCard;
      }
      this.livePainter.setFront(this.live.material.uniforms, this.liveCard, t, this.tilt, reveal);
    }
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  /** peint les posters dans l'atlas, un par image : la page reste fluide pendant qu'ils arrivent */
  private async paint(): Promise<void> {
    if (this.painting) return;
    this.painting = true;
    const cellW = TILE_W + GUTTER * 2;
    const cellH = TILE_H + GUTTER * 2;
    while (this.paintQueue.length) {
      const item = this.paintQueue.shift()!;
      const card = await this.cards.card(item.poster);
      const i = this.items.indexOf(item);
      const x = (i % COLS) * cellW;
      const y = Math.floor(i / COLS) * cellH;
      // la case entière (marges comprises) est effacée, puis le poster peint au milieu
      this.atlas.scissorTest = true;
      this.atlas.scissor.set(x, y, cellW, cellH);
      this.atlas.viewport.set(x, y, cellW, cellH);
      this.renderer.setRenderTarget(this.atlas);
      this.renderer.clear();
      this.atlas.scissor.set(x + GUTTER, y + GUTTER, TILE_W, TILE_H);
      this.atlas.viewport.set(x + GUTTER, y + GUTTER, TILE_W, TILE_H);
      this.atlasPainter.paint(card, 20 + item.poster.no * 0.37, new Vector2(), this.atlas);
      this.atlas.scissorTest = false;
      this.atlas.viewport.set(0, 0, this.atlas.width, this.atlas.height);
      this.renderer.setRenderTarget(null);
      card.dispose();
      item.painted = true;
      await new Promise(requestAnimationFrame);
    }
    this.painting = false;
  }

  // --------------------------------------------------------------------------- interaction

  private resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** le poster sous ce point (le plus proche de la caméra), en px depuis le coin haut-gauche */
  private pick(px: number, py: number): Item | null {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const x = px - w / 2;
    const y = h / 2 - py;
    let best: Item | null = null;
    for (const item of this.items) {
      if (item === this.openItem || item.fade > 0.5 || item.pixels < 2) continue;
      const halfH = item.pixels / 2;
      const halfW = halfH * ASPECT;
      if (Math.abs(x - item.screen.x) <= halfW && Math.abs(y - item.screen.y) <= halfH) {
        if (!best || item.screen.z < best.screen.z) best = item;
      }
    }
    return best;
  }

  private setHover(item: Item | null, x = 0, y = 0): void {
    if (item !== this.hovered) this.canvas.style.cursor = item ? 'pointer' : this.isOpen ? 'default' : 'grab';
    this.hovered = item;
    this.on.hover(item?.poster ?? null, x, y);
  }

  private listen(): void {
    const { canvas } = this;
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';
    let lastX = 0;
    let lastY = 0;
    let lastTime = 0;

    canvas.addEventListener('pointerdown', (event) => {
      if (this.isOpen) return;
      this.dragging = true;
      this.moved = 0;
      lastX = event.clientX;
      lastY = event.clientY;
      lastTime = performance.now();
      this.yawSpeed = 0;
      this.pitchSpeed = 0;
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', (event) => {
      this.mouse.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
      this.pointer.set(event.clientX, event.clientY);
      if (this.dragging) {
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        const now = performance.now();
        const dt = Math.max(1, now - lastTime) / 1000;
        this.moved += Math.abs(dx) + Math.abs(dy);
        this.yaw += dx * 0.006;
        this.pitch = Math.max(-0.7, Math.min(0.7, this.pitch + dy * 0.004));
        this.yawSpeed = (dx * 0.006) / dt;
        this.pitchSpeed = (dy * 0.004) / dt;
        lastX = event.clientX;
        lastY = event.clientY;
        lastTime = now;
        return;
      }
      if (this.isOpen || this.openItem) return;
      const box = canvas.getBoundingClientRect();
      this.setHover(this.pick(event.clientX - box.left, event.clientY - box.top), event.clientX, event.clientY);
    });
    const release = (event: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      canvas.style.cursor = 'grab';
      // un clic (pas un glisser) ouvre le poster dessous
      if (this.moved < 6) {
        const box = canvas.getBoundingClientRect();
        const item = this.pick(event.clientX - box.left, event.clientY - box.top);
        if (item) void this.open(item.poster.no);
      }
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', () => {
      if (!this.dragging) this.setHover(null);
    });
    // la molette fait tourner le nuage (la page, elle, ne défile pas)
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        if (this.isOpen) return;
        this.yawSpeed += Math.max(-1.5, Math.min(1.5, event.deltaY * 0.0025));
      },
      { passive: false },
    );
    // un clic à côté du poster ouvert le referme
    canvas.addEventListener('click', () => {
      if (this.isOpen && this.openAt < 0) this.close();
    });
  }

  /** Depuis la console : `gallery.bench(120)` — coût moyen d'une image (calcul + GPU), en ms. */
  bench(frames = 120): string {
    const gl = this.renderer.getContext();
    const pixel = new Uint8Array(4);
    const start = performance.now();
    for (let i = 0; i < frames; i++) {
      const t = start / 1000 + i / 60;
      this.update(t, 1 / 60);
      this.render(t);
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // attend que le GPU ait tout fini
    return `${((performance.now() - start) / frames).toFixed(2)} ms / image`;
  }

  destroy(): void {
    cancelAnimationFrame(this.request);
    this.renderer.dispose();
  }
}
