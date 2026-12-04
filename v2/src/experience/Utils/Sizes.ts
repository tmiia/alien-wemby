import EventEmitter from './EventEmitter';

/** Taille de la fenêtre et densité de pixels de l'écran (plafonnée ensuite par la qualité, voir Quality.ts). */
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
    this.pixelRatio = window.devicePixelRatio;
  }

  destroy(): void {
    window.removeEventListener('resize', this.onResize);
    this.clearListeners();
  }
}
