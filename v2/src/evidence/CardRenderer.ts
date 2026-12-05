import {
  CanvasTexture,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { VERT, setTotal } from './v1Card';
import { courtBall, courtLava, posterFrag } from './looks';
import { FONTS, FRAME_ASPECT, posterLabel } from './layout';
import type { Poster } from '../content/posters';

/**
 * Rend les posters : la « lave » du match (la matière des cartes du v1 : les gouttes de ses tirs et de sa défense, ici
 * sur un demi-terrain) est calculée dans une texture aux proportions du cadre de l'affiche, puis le recto l'y pose,
 * sous la mise en page dessinée (layout.ts). Les shaders sont dans looks.ts.
 */

/** les champs du v1, que le code des cartes attend tels quels */
function toCard(p: Poster) {
  return {
    no: p.no, d: p.date, opp: p.opponent, home: p.home, wl: p.result, sas: p.score[0], op: p.score[1],
    pts: p.pts, reb: p.reb, ast: p.ast, blk: p.blk, fga: p.fga, fgm: p.fgm, p: p.pHuman, tier: p.tier,
    att: p.att, dfn: p.dfn, warm: p.warm, balls: p.balls, marks_made: p.made, marks_blk: p.blocks,
  };
}

/** les polices de l'affiche (chargées par la page) doivent être prêtes avant de dessiner un poster */
let fontsReady: Promise<unknown> | null = null;
const fonts = () => (fontsReady ??= Promise.all(FONTS.map((font) => document.fonts.load(font))));

/** Un poster prêt à peindre : ses données pour les shaders et son étiquette dessinée. */
export class Card {
  readonly balls: Vector4[];
  readonly nb: number;
  readonly seed: number;
  readonly warm: number;
  readonly tier: number;
  readonly label: CanvasTexture;

  constructor(
    readonly poster: Poster,
    index: number,
  ) {
    const c = toCard(poster);
    this.seed = index * 3.7 + 1.3;
    this.balls = Array.from({ length: 24 }, (_, k) => new Vector4(...(c.balls[k] ? courtBall(c.balls[k]) : [0, 0, 0, 0])));
    this.nb = c.balls.length;
    this.warm = c.warm;
    this.tier = c.tier;
    this.label = new CanvasTexture(posterLabel(poster));
    this.label.anisotropy = 8;
  }

  dispose(): void {
    this.label.dispose();
  }
}

/** Les posters du v1 : leur ordre (la graine de chaque poster en dépend) et leur nombre. */
export class CardSet {
  private readonly index: Map<number, number>;

  constructor(readonly posters: Poster[]) {
    setTotal(posters.length);
    this.index = new Map(posters.map((p, i) => [p.no, i]));
  }

  async card(p: Poster): Promise<Card> {
    await fonts();
    return new Card(p, this.index.get(p.no) ?? 0);
  }
}

type Uniforms = Record<string, IUniform>;

/**
 * Le peintre : calcule la lave d'un poster dans sa texture, puis son recto, sur le renderer de la page.
 * Un seul jeu de matériaux sert à tous les posters : en créer un par poster recompilerait le shader
 * de la lave (~150 ms, la page gèle) à chaque fois.
 */
export class Painter {
  /** la lave du dernier poster peint */
  readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly lava = new ShaderMaterial({
    uniforms: {
      balls: { value: Array.from({ length: 24 }, () => new Vector4()) },
      nb: { value: 0 },
      time: { value: 0 },
      seed: { value: 0 },
      warm: { value: 0 },
      tier: { value: 0 },
      tilt: { value: new Vector2() },
    },
    vertexShader: VERT,
    fragmentShader: courtLava,
  });
  private readonly front: ShaderMaterial;

  /** `lavaWidth` : largeur de la texture de la lave (sa hauteur suit les proportions du cadre de l'affiche) */
  constructor(
    private readonly renderer: WebGLRenderer,
    lavaWidth = 480,
  ) {
    this.target = new WebGLRenderTarget(lavaWidth, Math.round(lavaWidth / FRAME_ASPECT));
    this.front = this.frontMaterial(VERT);
    this.scene.add(this.quad);
  }

  /**
   * un recto qui lit la lave de ce peintre (`vertexShader` : plein cadre, ou posé dans une scène ;
   * `fragmentShader` : le poster, ou le poster sur papier quand il est ouvert)
   */
  frontMaterial(vertexShader: string, fragmentShader = posterFrag): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: {
        labelT: { value: null as Texture | null },
        lavaT: { value: this.target.texture },
        time: { value: 0 },
        seed: { value: 0 },
        tier: { value: 0 },
        reveal: { value: 1 },
        tilt: { value: new Vector2() },
      },
      vertexShader,
      fragmentShader,
    });
  }

  /** compile les deux shaders sans bloquer la page (en parallèle quand le GPU le permet) */
  compile(): Promise<unknown> {
    const { renderer } = this;
    const previous = renderer.getRenderTarget();
    this.quad.material = this.lava;
    renderer.setRenderTarget(this.target);
    const lava = renderer.compileAsync(this.scene, this.camera);
    this.quad.material = this.front;
    renderer.setRenderTarget(null);
    const front = renderer.compileAsync(this.scene, this.camera);
    renderer.setRenderTarget(previous);
    return Promise.all([lava, front]);
  }

  /** calcule la lave du poster dans `target` */
  renderLava(card: Card, time: number, tilt: Vector2): void {
    const L = this.lava.uniforms;
    L.balls.value = card.balls;
    L.nb.value = card.nb;
    L.time.value = time;
    L.seed.value = card.seed;
    L.warm.value = card.warm;
    L.tier.value = card.tier;
    L.tilt.value.copy(tilt);
    this.quad.material = this.lava;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.camera);
  }

  /** règle un recto (celui du peintre, ou un recto posé dans une scène) pour ce poster */
  setFront(u: Uniforms, card: Card, time: number, tilt: Vector2, reveal = 1): void {
    u.labelT.value = card.label;
    u.time.value = time;
    u.seed.value = card.seed;
    u.tier.value = card.tier;
    u.reveal.value = reveal;
    u.tilt.value.copy(tilt);
  }

  /**
   * Peint le poster entier (lave puis recto) dans `target`, dans son cadre (`target.viewport`,
   * avec `scissor` pour n'effacer que ce cadre) : sert à remplir l'atlas des posters.
   */
  paint(card: Card, time: number, tilt: Vector2, target: WebGLRenderTarget): void {
    this.renderLava(card, time, tilt);
    this.setFront(this.front.uniforms, card, time, tilt);
    this.quad.material = this.front;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }
}
