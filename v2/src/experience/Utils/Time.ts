import EventEmitter from './EventEmitter';

/** Horloge temps réel : une impulsion `tick` par image, avec la durée écoulée et les images par seconde. */
export default class Time extends EventEmitter<{ tick: void }> {
  /** secondes depuis l'image précédente, plafonnées (un onglet en arrière-plan ne fait pas de saut) */
  delta = 1 / 60;
  /** images par seconde, lissées */
  fps = 60;

  private last = performance.now();
  private frame = 0;

  constructor() {
    super();
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    const elapsed = Math.max(1e-3, (now - this.last) / 1000);
    this.last = now;
    this.delta = Math.min(1 / 20, elapsed);
    this.fps += (1 / elapsed - this.fps) * 0.05;
    this.emit('tick');
    this.frame = requestAnimationFrame(this.tick);
  };

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.clearListeners();
  }
}
