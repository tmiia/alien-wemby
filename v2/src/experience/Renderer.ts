import { WebGLRenderer } from 'three';
import type Sizes from './Utils/Sizes';

/** Le moteur WebGL, branché sur le <canvas> de la page. */
export default class Renderer {
  readonly instance: WebGLRenderer;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly sizes: Sizes,
  ) {
    this.instance = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.resize();
  }

  resize(): void {
    this.instance.setPixelRatio(this.sizes.pixelRatio);
    this.instance.setSize(this.sizes.width, this.sizes.height);
  }

  destroy(): void {
    this.instance.dispose();
  }
}
