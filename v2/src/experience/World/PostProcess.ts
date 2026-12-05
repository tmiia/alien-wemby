import { Mesh, Scene, ShaderMaterial, Vector2, type BufferGeometry, type Texture } from 'three';
import vertexShader from '../shaders/common/fullscreen.vert';
import fragmentShader from '../shaders/post/fragment.glsl';
import { matter } from '../config';
import type Experience from '../Experience';

/** L'objectif : prend l'image de la matière et la pose à l'écran (flou, contraste, négatif, flash, grain). */
export default class PostProcess {
  private readonly scene = new Scene();
  private readonly material: ShaderMaterial;

  private readonly uniforms = {
    uSource: { value: null as Texture | null },
    uResolution: { value: new Vector2() },
    uTime: { value: 0 },
    uBlur: { value: matter.blur.value },
    uInvert: { value: 0 },
    uFlash: { value: 0 },
    uTint: { value: matter.tint.value },
  };

  constructor(
    private readonly experience: Experience,
    geometry: BufferGeometry,
  ) {
    this.material = new ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader });
    this.scene.add(new Mesh(geometry, this.material));
    this.resize();
  }

  resize(): void {
    this.uniforms.uResolution.value.set(this.experience.sizes.width, this.experience.sizes.height);
  }

  /** Compile le shader sans bloquer la page (voir Metabolism.compile) ; il dessine à l'écran. */
  compile(): Promise<unknown> {
    const { renderer, camera } = this.experience;
    renderer.instance.setRenderTarget(null);
    return renderer.instance.compileAsync(this.scene, camera.instance);
  }

  update(source: Texture): void {
    const { timeline, renderer, camera } = this.experience;
    const u = this.uniforms;
    u.uSource.value = source;
    u.uTime.value = timeline.time;
    u.uBlur.value = matter.blur.value;
    u.uInvert.value = timeline.invert;
    u.uFlash.value = timeline.flash;
    u.uTint.value = matter.tint.value;

    renderer.instance.setRenderTarget(null);
    renderer.instance.render(this.scene, camera.instance);
  }

  destroy(): void {
    this.material.dispose();
  }
}
