import EventEmitter from './EventEmitter';
import { render } from '../config';

/** Taille de la fenêtre et densité de pixels (plafonnée : au-delà, le coût GPU explose pour rien). */
export default class Sizes extends EventEmitter<{ resize: void }> {
  width = 0;
  height = 0;
  pixelRatio = 1;

  private readonly onResize = () => {
    this.measure();
    this.emit('resize');
  };

  constructor() {
    super();
    this.measure();
    window.addEventListener('resize', this.onResize);
  }

  private measure(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.pixelRatio = Math.min(render.maxPixelRatio, window.devicePixelRatio);
  }

  destroy(): void {
    window.removeEventListener('resize', this.onResize);
    this.clearListeners();
  }
}
