import EventEmitter from './Utils/EventEmitter';
import { easeOutRange, smoothRange } from './Utils/easing';
import { matter, timeline as T } from './config';

export type Phase = 'metabolism' | 'negative' | 'logo';

/**
 * Le déroulé de l'intro : métabolisme → flash négatif → le logo se forme et reste,
 * puis de rares cellules apparaissent de temps en temps autour de lui.
 * Ne dessine rien : calcule à chaque image les valeurs que le monde doit appliquer.
 */
export default class Timeline extends EventEmitter<{ restart: void }> {
  /** temps de l'intro (secondes réelles) */
  time = 0;
  /** temps de la matière : avance plus ou moins vite selon le tempo qui respire */
  simTime = 0;
  /** temps des cellules : comme simTime, puis ralenti une fois le logo posé */
  cellTime = 0;
  /** durée du pas de simulation de cette image, modulée par le tempo (0 en pause) */
  simDelta = 0;
  playing = true;

  /** 0 = page blanche, 1 = la matière a fini de naître */
  birth = 0;
  /** 0 = cellules, 1 = logo */
  logoMix = 0;
  /** aspiration de la matière vers le centre */
  pull = 0;
  /** cellules éparses autour du logo, une fois la narration terminée */
  ambient = 0;
  /** 1 = image en négatif */
  invert = 0;
  /** 1 = blanc total */
  flash = 0;

  get phase(): Phase {
    if (this.invert) return 'negative';
    return this.time >= T.logoIn[0] ? 'logo' : 'metabolism';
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

    const t = this.time;
    this.birth = smoothRange(T.birth[0], T.birth[1], t);
    this.logoMix = easeOutRange(T.logoIn[0], T.logoIn[1], t);
    // l'aspiration commence juste avant le flash, puis se relâche une fois le logo posé
    this.pull = smoothRange(T.negativeAt - 2, T.negativeAt + 3, t) * (1 - smoothRange(T.pullRelease[0], T.pullRelease[1], t));
    this.ambient = smoothRange(T.ambientIn[0], T.ambientIn[1], t);
    this.cellTime += this.simDelta * (1 - (1 - T.ambientPace) * this.ambient);
  }

  private updateFlash(): void {
    const n = this.time - T.negativeAt;
    let invert = n >= 0 && n < T.negativeLength ? 1 : 0;
    if ((n > 0.32 && n < 0.38) || (n > 0.62 && n < 0.66)) invert = 0; // deux glitchs dans le négatif
    this.invert = invert;
    this.flash = n >= 0 ? Math.exp(-n * 22) : 0;
  }

  togglePause(): void {
    this.playing = !this.playing;
  }

  jumpToFlash(): void {
    this.time = T.negativeAt - T.jumpLead;
  }

  restart(): void {
    this.time = 0;
    this.simTime = 0;
    this.cellTime = 0;
    this.emit('restart');
  }

  destroy(): void {
    this.clearListeners();
  }
}
