import EventEmitter from './EventEmitter';
import { qualityLevels } from '../config';

export type QualityLevel = (typeof qualityLevels)[number];

/**
 * Niveau de qualité courant : résolution de la simulation et densité de pixels.
 * Le choix automatique se fait par une mesure du GPU au démarrage (Experience.calibrate),
 * pas par la cadence d'affichage : un navigateur peut brider l'animation à 30 images / s
 * (économie de batterie, onglet en arrière-plan) sans que la machine soit lente.
 */
export default class Quality extends EventEmitter<{ change: void }> {
  level = 0;

  get current(): QualityLevel {
    return qualityLevels[this.level];
  }

  get count(): number {
    return qualityLevels.length;
  }

  /** Change de niveau. `silent` : sans prévenir (pendant la mesure, l'appelant redimensionne lui-même). */
  set(level: number, silent = false): void {
    const next = Math.min(qualityLevels.length - 1, Math.max(0, Math.round(level)));
    if (next === this.level) return;
    this.level = next;
    if (!silent) this.emit('change');
  }

  destroy(): void {
    this.clearListeners();
  }
}
