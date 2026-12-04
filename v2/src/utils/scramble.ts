/** signes utilisés pour le brouillage */
const GLYPHS = 'abcdefghijklmnopqrstuvwxyz-_/<>';

/** hasard déterministe : le même résultat pour les mêmes entrées (stable en pause, indépendant de la cadence) */
export const random = (a: number, b: number, c = 0): number => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * Apparition brouillée d'un texte : les lettres arrivent de gauche à droite sous forme de signes
 * au hasard, puis se fixent dans le désordre. `local` : secondes depuis le début, `duration` : durée totale.
 * Les blancs gardent leur place, donc le texte ne bouge pas pendant l'apparition.
 */
export function scrambleIn(text: string, local: number, duration: number, seed: number, rate = 16): string {
  if (local <= 0) return text.replace(/\S/g, ' ');
  if (local >= duration) return text;
  const tick = Math.floor(local * rate);
  const n = text.length;
  let out = '';
  for (let i = 0; i < n; i++) {
    const char = text[i];
    if (char === ' ') {
      out += ' ';
      continue;
    }
    const order = n > 1 ? i / (n - 1) : 0;
    const appear = order * duration * 0.35;
    const settle = duration * (0.35 + 0.45 * order + 0.2 * random(i, seed, 1));
    if (local < appear) out += ' ';
    else if (local < settle) out += GLYPHS[Math.floor(random(i, tick, seed + 7) * GLYPHS.length)];
    else out += char;
  }
  return out;
}
