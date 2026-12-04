import Debug from './Utils/Debug';
import Resources from './Utils/Resources';
import Sizes from './Utils/Sizes';
import Time from './Utils/Time';
import Camera from './Camera';
import Controls from './Controls';
import Renderer from './Renderer';
import Timeline from './Timeline';
import World from './World/World';
import { STATUS_EVENT, type ExperienceStatus } from './status';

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
  readonly resources = new Resources();
  readonly camera = new Camera();
  readonly timeline = new Timeline();
  readonly renderer: Renderer;
  readonly controls: Controls;
  readonly world: World;

  static start(canvas: HTMLCanvasElement): Experience {
    return (Experience.instance ??= new Experience(canvas));
  }

  private constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas, this.sizes);
    this.controls = new Controls(this.timeline);
    this.world = new World(this);

    this.sizes.on('resize', () => this.resize());
    this.time.on('tick', () => this.update());
    window.experience = this;
  }

  private resize(): void {
    this.renderer.resize();
    this.world.resize();
  }

  private update(): void {
    this.timeline.update(this.time.delta);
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

  /** Coût GPU moyen d'une image : calcule `frames` images d'affilée (1/60 s chacune) et attend le GPU. */
  bench(frames = 120): string {
    if (!this.world.ready) return 'pas encore prêt';
    const gl = this.renderer.instance.getContext();
    const pixel = new Uint8Array(4);
    const wasPlaying = this.timeline.playing;
    this.timeline.playing = true; // même en pause, la mesure fait avancer le temps
    const start = performance.now();
    for (let i = 0; i < frames; i++) {
      this.timeline.update(1 / 60);
      this.world.update();
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    this.timeline.playing = wasPlaying;
    return `${((performance.now() - start) / frames).toFixed(2)} ms / image`;
  }

  destroy(): void {
    this.time.destroy();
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
