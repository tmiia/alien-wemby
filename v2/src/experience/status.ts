import type { Phase } from './Timeline';

/** Ce que l'expérience publie à chaque image pour l'interface (HUD), sans dépendre d'elle. */
export interface ExperienceStatus {
  phase: Phase;
  time: number;
  fps: number;
  playing: boolean;
}

export const STATUS_EVENT = 'alien:status';

declare global {
  interface WindowEventMap {
    [STATUS_EVENT]: CustomEvent<ExperienceStatus>;
  }
}
