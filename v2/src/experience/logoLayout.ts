import { logo } from './config';

export interface LogoLayout {
  /** taille du logo, en fraction de la hauteur de l'écran (le côté du carré de la texture) */
  size: number;
  /** hauteur du centre du logo, de 0 (bas) à 1 (haut), comme dans le shader */
  center: number;
  /** centre du logo, en pixels CSS depuis le coin haut gauche */
  x: number;
  y: number;
  /** côté du carré de la texture du logo, en pixels CSS */
  side: number;
}

/**
 * Où se trouve le logo à l'écran : dans la zone [data-logo-frame] de la page (au-dessus du texte),
 * sinon au centre. Partagé par la simulation (shader) et les éléments de la page qui s'y accrochent.
 */
export function logoLayout(width: number, height: number): LogoLayout {
  let size = logo.size * Math.min(1, (width / height) * logo.fitWidth);
  let center = 0.5;
  const frame = document.querySelector('[data-logo-frame]')?.getBoundingClientRect();
  if (frame && frame.height > 0) {
    center = 1 - (frame.top + frame.height / 2) / height;
    size = Math.min(size, frame.height / height);
  }
  return { size, center, x: width / 2, y: height * (1 - center), side: size * height };
}

/** Évènement envoyé (sur window) quand la place du logo change : les éléments de la page s'y recalent. */
export const LOGO_LAYOUT_EVENT = 'alien:logo-layout';

declare global {
  interface WindowEventMap {
    [LOGO_LAYOUT_EVENT]: CustomEvent<LogoLayout>;
  }
}
