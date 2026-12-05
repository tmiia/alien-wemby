import { SHEET_POINTS } from './looks';

/** combien la feuille se plie par unité de vitesse vers la caméra (rad par unité de scène / s) */
const GAIN = 0.26;
/** le pli le plus fort que la vitesse peut demander au haut de la feuille (~55°) */
const MAX_ANGLE = 0.95;
/**
 * Réglée pour que tout le geste se joue pendant le vol vers la caméra (1,1 s) : le haut se plie quand la feuille
 * prend de la vitesse, la vague descend pendant qu'elle freine, et elle arrive à plat.
 * Le haut suit la traction vite et sans rebond…
 */
const TOP_STIFFNESS = 300;
const TOP_DAMPING = 24;
/** …chaque point suit celui du dessus, en retard et un peu moins fort : la vague qui descend la feuille */
const STIFFNESS = 520;
const DAMPING = 17;
const FALLOFF = 0.8;
/**
 * Le coin qui mène : celui qui fait face à la destination. Il dépend du rapport entre la vitesse de côté et la
 * vitesse vers la caméra (`SIDE` : à partir de quelle pente le coin mène entièrement) ; il n'est lu qu'au-dessus de
 * `MIN_SPEED` (une feuille presque immobile n'a pas de direction) et il change en douceur (`LEAD_RATE`, par s).
 */
const SIDE = 0.3;
const MIN_SPEED = 0.3;
const LEAD_RATE = 10;
/** pas de la simulation (s) : stable quelle que soit la cadence de l'écran */
const STEP = 1 / 240;

/**
 * La feuille qu'on tire par le haut : une chaîne de ressorts, du haut vers le bas.
 * Le haut se plie selon la vitesse de la feuille vers la caméra (en avant quand elle approche, en arrière quand
 * elle repart) ; chaque point suit le précédent avec retard. Quand la feuille s'arrête, le haut se redresse et la
 * vague finit de descendre puis s'éteint. On la tire par le coin du haut qui fait face à sa destination (`lead` :
 * -1 le gauche, 1 le droit, 0 le milieu du haut si elle vient droit vers nous), et la vague traverse la feuille
 * en diagonale. `angles` et `lead` vont tels quels dans les uniformes `bend` et `lead` de PAPER_VERT.
 */
export default class SheetMotion {
  readonly angles = new Array<number>(SHEET_POINTS).fill(0);
  lead = 0;
  private readonly speeds = new Array<number>(SHEET_POINTS).fill(0);
  private rest = 0;

  /** `velocity` : vitesse de la feuille vers la caméra ; `sideways` : vers la droite (unités de scène / s) */
  update(dt: number, velocity: number, sideways: number): void {
    const { angles: a, speeds: w } = this;
    if (Math.hypot(velocity, sideways) > MIN_SPEED) {
      const lead = Math.max(-1, Math.min(1, sideways / (Math.abs(velocity) * SIDE)));
      this.lead += (lead - this.lead) * (1 - Math.exp(-dt * LEAD_RATE));
    }
    const target = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, GAIN * velocity));
    this.rest += dt;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      for (let i = 0; i < a.length; i++) {
        const goal = i === 0 ? target : a[i - 1] * FALLOFF;
        const [k, c] = i === 0 ? [TOP_STIFFNESS, TOP_DAMPING] : [STIFFNESS, DAMPING];
        w[i] += (k * (goal - a[i]) - c * w[i]) * STEP;
      }
      for (let i = 0; i < a.length; i++) a[i] += w[i] * STEP;
    }
  }

  /** à plat et immobile */
  reset(): void {
    this.angles.fill(0);
    this.speeds.fill(0);
    this.lead = 0;
    this.rest = 0;
  }
}
