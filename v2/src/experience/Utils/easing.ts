/** Position (0 → 1) de `value` entre `from` et `to`, bornée. */
const progress = (from: number, to: number, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Départ et arrivée en douceur, régulier au milieu. */
export const smoothRange = (from: number, to: number, value: number) => {
  const x = progress(from, to, value);
  return x * x * (3 - 2 * x);
};

/** Démarre tout de suite, se pose lentement. */
export const easeOutRange = (from: number, to: number, value: number) => 1 - Math.pow(1 - progress(from, to, value), 3);
