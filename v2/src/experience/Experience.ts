import Debug from './Utils/Debug';
import Quality from './Utils/Quality';
import Resources from './Utils/Resources';
import Sizes from './Utils/Sizes';
import Time from './Utils/Time';
import Camera from './Camera';
import Controls from './Controls';
import Renderer from './Renderer';
import Timeline from './Timeline';
import World from './World/World';
import { RETURN_KEY, STATUS_EVENT, type ExperienceStatus } from './status';
import { calibration, timeline as T } from './config';

/** le niveau de qualité trouvé par la mesure du GPU, gardé pour la durée de l'onglet */
const QUALITY_KEY = 'alien:quality';

declare global {
  interface Window {
    /** accès depuis la console du navigateur, ex. `experience.bench(240)` */
    experience?: Experience;
  }
}

/**
 * Le chef d'orchestre : crée chaque partie, les relie, fait tourner la boucle.
 * Une seule instance par page (`Experience.start(canvas)`).
 */
export default class Experience {
  private static instance: Experience | null = null;

  readonly debug = new Debug();
  readonly sizes = new Sizes();
  readonly time = new Time();
  readonly quality = new Quality();
  readonly resources = new Resources();
  readonly camera = new Camera();
  readonly timeline = new Timeline();
  readonly renderer: Renderer;
  readonly controls: Controls;
  readonly world: World;

  private resizeTimer = 0;
  /** le niveau de qualité est choisi : l'intro peut commencer (la mesure gèle la page, elle doit tomber avant) */
  private calibrated = false;

  static start(canvas: HTMLCanvasElement): Experience {
    return (Experience.instance ??= new Experience(canvas));
  }

  private constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas, this.sizes, this.quality);
    this.controls = new Controls(this.timeline);
    this.world = new World(this);

    // de retour depuis la page evidence : on a déjà vu l'intro, l'accueil reprend tout de suite dans son état final
    if (Experience.returningFromEvidence()) {
      const t = this.timeline;
      t.time = t.simTime = t.cellTime = T.returnAt;
      t.update(0);
    }

    // on mesure une fois la page entièrement chargée et deux images affichées : avant, le navigateur
    // est encore occupé (polices, scripts) et la mesure serait trop pessimiste.
    // La mesure bloque la page près d'une seconde : on ne la fait qu'une fois par onglet, et on reprend
    // ensuite le niveau trouvé (retour depuis evidence, rechargement), sans quoi l'accueil saccade en arrivant
    void this.world.whenReady.then(() => {
      const known = sessionStorage.getItem(QUALITY_KEY);
      if (known !== null) {
        this.quality.set(Number(known));
        this.calibrated = true;
        return;
      }
      const afterLoad = () => requestAnimationFrame(() => requestAnimationFrame(() => this.calibrate()));
      if (document.readyState === 'complete') afterLoad();
      else window.addEventListener('load', afterLoad, { once: true });
    });
    this.sizes.on('resize', () => {
      this.resize();
      // un écran plus grand coûte plus cher : on remesure une fois le redimensionnement terminé
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.calibrate(), calibration.resizeDelay);
    });
    this.quality.on('change', () => this.resize());
    this.time.on('tick', () => this.update());
    window.experience = this;
  }

  /**
   * On revient de la page evidence par son lien « Close » (ou Échap), ou par le bouton retour du navigateur.
   * Toute autre arrivée (adresse tapée, rechargement, lien extérieur) rejoue l'intro.
   */
  private static returningFromEvidence(): boolean {
    // « Close » et Échap le notent juste avant de partir (voir pages/evidence.astro) ; la note ne sert qu'une fois
    const closed = sessionStorage.getItem(RETURN_KEY) !== null;
    sessionStorage.removeItem(RETURN_KEY);
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (entry?.type === 'reload') return false;
    if (closed) return true;
    // retour arrière depuis evidence : l'API Navigation dit d'où l'on vient
    if (entry?.type !== 'back_forward') return false;
    const navigation = (window as unknown as { navigation?: { activation?: { from?: { url?: string } | null } } }).navigation;
    const from = navigation?.activation?.from?.url ?? document.referrer;
    try {
      return new URL(from).origin === window.location.origin && new URL(from).pathname.startsWith('/evidence');
    } catch {
      return false;
    }
  }

  private resize(): void {
    this.renderer.resize();
    this.world.resize();
  }

  private update(): void {
    // l'intro ne démarre qu'une fois la matière prête et la qualité choisie :
    // avant, la page reste blanche et le temps ne compte pas
    this.timeline.update(this.world.ready && this.calibrated ? this.time.delta : 0);
    this.world.update();
    this.publishStatus();
  }

  private publishStatus(): void {
    const detail: ExperienceStatus = {
      phase: this.timeline.phase,
      time: this.timeline.time,
      fps: this.time.fps,
      playing: this.timeline.playing,
    };
    window.dispatchEvent(new CustomEvent(STATUS_EVENT, { detail }));
  }

  /**
   * Choisit le niveau de qualité en mesurant le GPU : on calcule quelques images de la phase
   * la plus coûteuse à chaque niveau, du plus beau au plus léger, et on garde le premier qui tient
   * dans le budget. Dure une fraction de seconde ; la matière repart ensuite d'une page blanche.
   */
  private calibrate(): void {
    if (!this.world.ready) return;
    const t = this.timeline;
    const saved = { time: t.time, simTime: t.simTime, cellTime: t.cellTime };
    let cost = 0;
    for (let level = 0; level < this.quality.count; level++) {
      this.quality.set(level, true);
      this.resize();
      t.time = calibration.at;
      t.simTime = calibration.at;
      t.cellTime = calibration.at;
      if (level === 0) this.measure(calibration.warmup);
      cost = Math.min(
        this.measure(calibration.frames),
        this.measure(calibration.frames),
        this.measure(calibration.frames),
      );
      if (cost <= calibration.frameBudget) break;
    }
    t.time = saved.time;
    t.simTime = saved.simTime;
    t.cellTime = saved.cellTime;
    t.update(0);
    this.world.clear();
    this.world.update(); // redessine tout de suite l'écran, pour ne jamais montrer une image de la mesure
    sessionStorage.setItem(QUALITY_KEY, String(this.quality.level));
    this.calibrated = true;
    console.info(`[qualité] « ${this.quality.current.label} » : ${cost.toFixed(1)} ms par image au moment le plus coûteux`);
  }

  /** Coût moyen d'une image en ms : calcule `frames` images d'affilée (1/60 s chacune) et attend le GPU. */
  private measure(frames: number): number {
    const gl = this.renderer.instance.getContext();
    const pixel = new Uint8Array(4);
    const wasPlaying = this.timeline.playing;
    this.timeline.playing = true; // même en pause, la mesure fait avancer le temps
    const start = performance.now();
    for (let i = 0; i < frames; i++) {
      this.timeline.update(1 / 60);
      this.world.update();
    }
    this.renderer.instance.setRenderTarget(null); // lecture sur l'écran (8 bits), pas sur la simulation (demi-flottants)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // attend que le GPU ait tout fini
    this.timeline.playing = wasPlaying;
    return (performance.now() - start) / frames;
  }

  /** Depuis la console : `experience.bench(240)`. */
  bench(frames = 120): string {
    if (!this.world.ready) return 'pas encore prêt';
    return `${this.measure(frames).toFixed(2)} ms / image`;
  }

  destroy(): void {
    window.clearTimeout(this.resizeTimer);
    this.time.destroy();
    this.quality.destroy();
    this.sizes.destroy();
    this.controls.destroy();
    this.timeline.destroy();
    this.world.destroy();
    this.resources.destroy();
    this.renderer.destroy();
    this.debug.destroy();
    if (window.experience === this) delete window.experience;
    Experience.instance = null;
  }
}
