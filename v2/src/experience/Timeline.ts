import EventEmitter from './Utils/EventEmitter';
import { easeOutRange, smoothRange } from './Utils/easing';
import { matter, timeline as T } from './config';

export type Phase = 'metabolism' | 'negative' | 'logo';

/**
 * Le déroulé de la boucle de 40 s : métabolisme → flash négatif → logo → dissolution.
 * Ne dessine rien : calcule à chaque image les valeurs que le monde doit appliquer.
 */
export default class Timeline extends EventEmitter<{ restart: void }> {
  /** temps de la boucle (secondes réelles) */
  time = 0;
  /** temps de la matière : avance plus ou moins vite selon le tempo qui respire */
  simTime = 0;
  /** durée du pas de simulation de cette image, modulée par le tempo (0 en pause) */
  simDelta = 0;
  playing = true;

  /** 0 = cellules, 1 = logo */
  logoMix = 0;
  /** aspiration de la matière vers le centre */
  pull = 0;
  /** 1 = image en négatif */
  invert = 0;
  /** 1 = blanc total */
  flash = 0;

  get loopTime(): number {
    return this.time % T.loop;
  }

  get phase(): Phase {
    if (this.invert) return 'negative';
    const t = this.loopTime;
    return t >= T.logoIn[0] && t < T.logoOut[1] ? 'logo' : 'metabolism';
  }

  update(delta: number): void {
    this.simDelta = 0;
    if (this.playing) this.advance(delta);
    this.updateFlash();
  }

  private advance(delta: number): void {
    this.time += delta;
    // tempo qui respire : la matière accélère, ralentit, presque s'arrête, repart — jamais une vitesse constante
    const breathing = matter.breathing.value;
    const pace =
      1 + breathing * (0.75 * Math.sin(this.time * 0.23) * Math.sin(this.time * 0.113 + 1.3) + 0.25 * Math.sin(this.time * 0.61));
    this.simDelta = delta * Math.max(0.15, pace);
    this.simTime += this.simDelta;

    const t = this.loopTime;
    this.logoMix = easeOutRange(T.logoIn[0], T.logoIn[1], t) * (1 - smoothRange(T.logoOut[0], T.logoOut[1], t));
    // l'aspiration commence juste avant le flash, puis se relâche pendant que le logo tient (invisible : tout est logo)
    this.pull =
      smoothRange(T.negativeAt - 2, T.negativeAt + 3, t) * (1 - smoothRange(T.logoIn[1] + 1, T.logoOut[0] - 1, t));
  }

  private updateFlash(): void {
    const n = this.loopTime - T.negativeAt;
    let invert = n >= 0 && n < T.negativeLength ? 1 : 0;
    if ((n > 0.32 && n < 0.38) || (n > 0.62 && n < 0.66)) invert = 0; // deux glitchs dans le négatif
    this.invert = invert;
    this.flash = n >= 0 ? Math.exp(-n * 22) : 0;
  }

  togglePause(): void {
    this.playing = !this.playing;
  }

  jumpToFlash(): void {
    this.time = Math.floor(this.time / T.loop) * T.loop + T.negativeAt - T.jumpLead;
  }

  restart(): void {
    this.time = 0;
    this.simTime = 0;
    this.emit('restart');
  }

  destroy(): void {
    this.clearListeners();
  }
}
