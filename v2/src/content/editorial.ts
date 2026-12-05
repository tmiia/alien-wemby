import { timeline } from '../experience/config';

/**
 * Le texte qui accompagne le logo une fois l'intro finie.
 *
 * Les chiffres viennent du modèle « humain » du v1 (v1-poc/twoway.py, exportés dans v1-poc/alien/data.js) :
 * saisons régulières 2025-26 et 2026-27, données publiques NBA.
 */

/**
 * moment d'apparition (s), quand « him. » finit de s'effacer ; le tracker a commencé 1,6 s plus tôt
 * et continue de se dessiner pendant que le texte arrive
 */
export const appearAt = timeline.negativeAt + 7.6;

/** numéro du dossier, au-dessus du texte principal */
export const issue = '[N°01]';

export const headline =
  'We trained an AI on every 7-footer in the NBA and taught it what a human performance looks like. ' +
  'Then we showed it Victor Wembanyama.';

export const body =
  'The model learned from 1,383 games played by 24 other centers standing 7′0″ or taller: ' +
  'points above expectation on offense, blocks and points prevented on defense. ' +
  'For each of Victor’s games, it estimates the chance that a human big does as well on both ends, the same night. ' +
  'On a typical night: 1 in 182. The model calls it suspicious.';

/** colonne de gauche : le sujet */
export const subject = [
  'SUBJECT W-01',
  'VICTOR WEMBANYAMA',
  '7′4″ · 2.24 M · SAS',
  '83 GAMES · 29.9 MIN',
  '26.7 PTS · 11.9 REB · 3.3 BLK',
];

/** colonne de droite : ce que le modèle en dit */
export const findings = [
  'P(HUMAN) · MEDIAN 0.55 %',
  'NEXT BIG · J. EMBIID 7.8 %',
  '49 GAMES < 1 / 100',
  '19 GAMES < 1 / 1,000',
  '277 BLK · ×2.79 EXPECTED',
];

/** petites notes sous les colonnes */
export const notes = {
  left: '(01) 582 PLAYERS SCANNED',
  right: '(02) 3 GAMES OFF THE SCALE',
};
