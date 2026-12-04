import { WebGLRenderer } from 'three';
import type Quality from './Utils/Quality';
import type Sizes from './Utils/Sizes';

/** Le moteur WebGL, branché sur le <canvas> de la page. */
export default class Renderer {
  readonly instance: WebGLRenderer;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly sizes: Sizes,
    private readonly quality: Quality,
  ) {
    this.instance = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.resize();
  }

  /** densité de pixels réellement utilisée : celle de l'écran, plafonnée par le niveau de qualité */
  get pixelRatio(): number {
    return Math.min(this.sizes.pixelRatio, this.quality.current.maxPixelRatio);
  }

  resize(): void {
    this.instance.setPixelRatio(this.pixelRatio);
    this.instance.setSize(this.sizes.width, this.sizes.height);
  }

  destroy(): void {
    this.instance.dispose();
  }
}
