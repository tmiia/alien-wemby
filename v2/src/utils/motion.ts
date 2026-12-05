/**
 * Les courbes de mouvement de la page, partagées par le tracker et le texte : tout ce qui apparaît
 * démarre en douceur et se pose lentement, pour que les animations s'enchaînent comme un seul geste.
 */

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** avancement (0 → 1) d'une animation qui commence à `at` et dure `duration` */
export const progress = (t: number, at: number, duration: number) => clamp01((t - at) / duration);

/** part vite, se pose très lentement : les traits qui se dessinent */
export const easeOut = (v: number) => 1 - (1 - v) ** 4;

/** démarre et se pose en douceur : les fondus, les déplacements */
export const easeInOut = (v: number) => (v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2);

/** comme easeOut, avec un léger dépassement avant de se poser : les points qui éclosent */
export const easeOutBack = (v: number, overshoot = 1.4) => 1 + (overshoot + 1) * (v - 1) ** 3 + overshoot * (v - 1) ** 2;
