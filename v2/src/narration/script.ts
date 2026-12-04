import { timeline } from '../experience/config';

/**
 * Une réplique de la narration, calée sur le temps de l'intro (secondes).
 * Elle apparaît à partir de `at`, reste affichée, puis disparaît.
 */
export interface Line {
  text: string;
  /** début de l'apparition */
  at: number;
  /** lettres par seconde (vitesse de l'apparition) */
  speed: number;
  /** durée d'affichage une fois le texte complet */
  hold: number;
  /** durée de la disparition (0 = coupé net) */
  fade: number;
}

/**
 * Manière d'apparaître :
 * - 'shuffle' : les lettres arrivent brouillées (signes au hasard) et se fixent une à une, avec des glitchs ;
 * - 'type' : machine à écrire, lettre par lettre avec un curseur.
 */
export const effect: 'shuffle' | 'type' = 'shuffle';

const flash = timeline.negativeAt;

/**
 * Le dialogue d'intro, serré sur le flash :
 * - une réplique pendant le métabolisme ;
 * - « who ? » tombe juste avant le flash et reste affiché à travers lui ;
 * - un silence : le logo se forme ;
 * - une fois le logo là, « him. » tombe dessous.
 */
export const script: Line[] = [
  { text: "I don't think he is human", at: flash - 5.6, speed: 24, hold: 1.0, fade: 0.35 },
  { text: 'who ?', at: flash - 0.6, speed: 14, hold: 1.3, fade: 0.4 },
  { text: 'him.', at: flash + 2.6, speed: 16, hold: 3.2, fade: 1.0 },
];

/** Durée de l'apparition d'une réplique (un minimum, pour que le brouillage ait le temps de se voir). */
export const revealDuration = (line: Line) => Math.max(0.45, line.text.length / line.speed);

/** Fin de la réplique, disparition comprise. */
export const lineEnd = (line: Line) => line.at + revealDuration(line) + line.hold + line.fade;
