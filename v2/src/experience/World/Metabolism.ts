import {
  HalfFloatType,
  LinearFilter,
  Mesh,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type BufferGeometry,
  type Texture,
} from 'three';
import vertexShader from '../shaders/common/fullscreen.vert';
import fragmentShader from '../shaders/metabolism/fragment.glsl';
import { logo, matter } from '../config';
import { LOGO_LAYOUT_EVENT, logoLayout } from '../logoLayout';
import type Experience from '../Experience';

/**
 * La matière : simulation en ping-pong entre deux images.
 * À chaque pas, on lit l'image précédente (`read`) et on écrit la nouvelle (`write`), puis on échange.
 * Les images sont en demi-flottants pour que l'effacement vers le blanc ne fasse pas d'escaliers.
 */
export default class Metabolism {
  private read = Metabolism.createTarget();
  private write = Metabolism.createTarget();
  private readonly scene = new Scene();
  private readonly material: ShaderMaterial;

  private readonly uniforms = {
    uPrevious: { value: null as Texture | null },
    uLogo: { value: null as Texture | null },
    uResolution: { value: new Vector2() },
    uTime: { value: 0 },
    uCellTime: { value: 0 },
    uDelta: { value: 1 / 60 },
    uSize: { value: matter.size.value },
    uPresence: { value: matter.presence.value },
    uSpeed: { value: matter.speed.value },
    uDeformation: { value: matter.deformation.value },
    uFlow: { value: matter.flow.value },
    uFade: { value: matter.fade.value },
    uLineWidth: { value: matter.lineWidth.value },
    uGradientLength: { value: matter.gradientLength.value },
    uGradientDensity: { value: matter.gradientDensity.value },
    uBirth: { value: 0 },
    uLogoMix: { value: 0 },
    uLogoSize: { value: logo.size },
    uLogoCenter: { value: 0.5 },
    uAmbient: { value: 0 },
    uAmbientRarity: { value: logo.ambientRarity },
    uAmbientOpacity: { value: logo.ambientOpacity },
    uAmbientClock: { value: 0 },
    uPull: { value: 0 },
  };

  constructor(
    private readonly experience: Experience,
    geometry: BufferGeometry,
    logoTexture: Texture,
  ) {
    this.uniforms.uLogo.value = logoTexture;
    this.material = new ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader });
    this.scene.add(new Mesh(geometry, this.material));
    this.resize();
  }

  private static createTarget(): WebGLRenderTarget {
    return new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
  }

  /** L'image la plus récente de la matière. */
  get texture(): Texture {
    return this.read.texture;
  }

  resize(): void {
    const { width, height } = this.experience.sizes;
    const { pixelRatio } = this.experience.renderer;
    const h = Math.min(this.experience.quality.current.simMaxHeight, Math.round(height * pixelRatio));
    const w = Math.round((h * width) / height);
    this.read.setSize(w, h);
    this.write.setSize(w, h);
    this.uniforms.uResolution.value.set(w, h);
    // la place du logo (au-dessus du texte de la page) ; on la publie pour ce qui s'y accroche (le tracker)
    const layout = logoLayout(width, height);
    this.uniforms.uLogoSize.value = layout.size;
    this.uniforms.uLogoCenter.value = layout.center;
    window.dispatchEvent(new CustomEvent(LOGO_LAYOUT_EVENT, { detail: layout }));
    this.clear();
  }

  /**
   * Compile le shader sans bloquer la page (en parallèle quand le GPU le permet) :
   * compilé au premier rendu, il gèlerait l'écran ~100 ms. On compile pour la cible où il dessine.
   */
  compile(): Promise<unknown> {
    const { renderer, camera } = this.experience;
    renderer.instance.setRenderTarget(this.write);
    const done = renderer.instance.compileAsync(this.scene, camera.instance);
    renderer.instance.setRenderTarget(null);
    return done;
  }

  /** Repart d'une page blanche. */
  clear(): void {
    const renderer = this.experience.renderer.instance;
    renderer.setClearColor(0xffffff, 1);
    for (const target of [this.read, this.write]) {
      renderer.setRenderTarget(target);
      renderer.clear();
    }
    renderer.setRenderTarget(null);
  }

  /** Un seul pas de simulation par image, et aucun en pause. */
  update(): void {
    const { timeline, renderer, camera } = this.experience;
    if (timeline.simDelta <= 0) return;

    const u = this.uniforms;
    u.uTime.value = timeline.simTime;
    u.uCellTime.value = timeline.cellTime;
    u.uDelta.value = timeline.simDelta;
    u.uBirth.value = timeline.birth;
    u.uLogoMix.value = timeline.logoMix;
    u.uPull.value = timeline.pull;
    u.uAmbient.value = timeline.ambient;
    u.uAmbientClock.value = timeline.time * logo.ambientDrift + logo.ambientPhase;
    u.uSize.value = matter.size.value;
    u.uPresence.value = matter.presence.value;
    u.uSpeed.value = matter.speed.value;
    u.uDeformation.value = matter.deformation.value;
    u.uFlow.value = matter.flow.value;
    u.uFade.value = matter.fade.value;
    u.uLineWidth.value = matter.lineWidth.value;
    u.uGradientLength.value = matter.gradientLength.value;
    u.uGradientDensity.value = matter.gradientDensity.value;
    u.uPrevious.value = this.read.texture;

    renderer.instance.setRenderTarget(this.write);
    renderer.instance.render(this.scene, camera.instance);
    [this.read, this.write] = [this.write, this.read];
  }

  destroy(): void {
    this.read.dispose();
    this.write.dispose();
    this.material.dispose();
  }
}
