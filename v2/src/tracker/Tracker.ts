import game from '../data/last-game.json';
import { appearAt } from '../content/editorial';
import type { LogoLayout } from '../experience/logoLayout';
import { random, scrambleIn } from '../utils/scramble';
import { clamp01, easeInOut, easeOut, easeOutBack } from '../utils/motion';

/**
 * Le tracker : la raquette du dernier match de Wemby, couchée sur le côté gauche du logo, le cercle (le panier)
 * accroché au logo. Chaque tir ou contre est un point, reliés dans l'ordre du match comme un suivi de « blobs ».
 * Le tout est dessiné en SVG (traits fins et nets) ; la partie qui passe sous le logo est masquée (voir mask.ts).
 *
 * Coordonnées du terrain : celles de la NBA, en dixièmes de pied, le cercle en (0, 0),
 * x le long de la ligne de fond, y vers le milieu du terrain.
 */

type Action = (typeof game.actions)[number];

const NS = 'http://www.w3.org/2000/svg';

/**
 * déroulé (s, temps de l'intro) : le tracker commence à se dessiner pendant que « him. » s'efface,
 * un peu avant le texte de la page (appearAt), puis les deux continuent ensemble : les actions tombent
 * encore pendant que le texte arrive, et le bouton apparaît avec lui.
 */
const START = appearAt - 1.6;
const ACTIONS_AT = START + 1.1;
const ACTIONS_SPAN = 3.6; // les actions arrivent une à une, dans l'ordre du match, lentement au début et à la fin
const LABELS_AT = ACTIONS_AT + ACTIONS_SPAN * 0.7;
const BUTTON_AT = appearAt + 0.7;
const CURSOR_AT = ACTIONS_AT + ACTIONS_SPAN + 0.5;
const CURSOR_STEP = 1.6; // le curseur passe d'une action à la suivante
const CURSOR_MOVE = 0.45;

/** durées par défaut (s) */
const DRAW = 1.5; // un trait qui se dessine
const FADE = 1.2; // un trait qui apparaît en fondu
const POP = 0.6; // un point qui éclôt

/** opacité du dessin (le bouton reste à pleine opacité) */
const OPACITY = 0.15;

/** inclinaison du terrain (radians) : il descend un peu vers la gauche */
const TILT = (12 * Math.PI) / 180;

/** décalage du panier vers la gauche depuis le centre du logo (en côtés du carré du logo ; 0 : au centre) */
const HUB_OFFSET = 0;

/** les traits qui relient les actions au logo partent après l'apparition de leur point */
const LINK_DELAY = 0.25;

/** cercles de distance autour du panier (dixièmes de pied) */
const RINGS = [50, 100, 150, 250, 350];


interface Animated {
  el: SVGElement | HTMLElement;
  kind: 'draw' | 'fade' | 'pop' | 'text';
  at: number;
  length: number;
  /** durée de l'animation (s), sinon la durée par défaut de son genre */
  duration?: number;
  text?: string;
  seed?: number;
  shown?: string;
  value?: number;
}

export default class Tracker {
  private items: Animated[] = [];
  private actions: { action: Action; x: number; y: number }[] = [];
  private track: SVGPathElement | null = null;
  private trackStops: number[] = [];
  /** moment d'apparition de chaque action (s) */
  private actionTimes: number[] = [];
  private cursor: SVGGElement | null = null;
  private readout: SVGTextElement | null = null;
  private readoutShown = '';
  private lastTime = -1;

  /**
   * @param svg le dessin
   * @param button le bouton « extract the evidence », placé là où le dessin lui fait de la place
   */
  constructor(
    private readonly svg: SVGSVGElement,
    private readonly button: HTMLElement | null = null,
  ) {}

  /** Redessine tout pour une nouvelle place du logo (taille de l'écran). */
  build(layout: LogoLayout, frame: DOMRect): void {
    const { svg } = this;
    const width = window.innerWidth;
    const height = window.innerHeight;
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    this.items = [];
    this.actionTimes = [];

    // en grand, en fond d'écran : la ligne de fond (50 pieds) occupe presque toute la hauteur de l'écran,
    // le panier au bord gauche du logo, le terrain part vers la gauche et sort de l'écran
    const hubX = layout.x - layout.side * HUB_OFFSET;
    const hubY = layout.y;
    const margin = 20;
    const k = Math.max(0.3, Math.min((0.92 * height) / 500, (0.9 * width) / 350));
    // le terrain part vers la gauche, incliné vers le bas (TILT) pour passer un peu sous le logo
    const cos = Math.cos(TILT);
    const sin = Math.sin(TILT);
    const at = (x: number, y: number): [number, number] => [hubX - (y * cos + x * sin) * k, hubY + (y * sin - x * cos) * k];
    const path = (points: [number, number][]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${at(x, y).map((v) => v.toFixed(1)).join(' ')}`).join('');
    const arc = (cx: number, cy: number, r: number, from: number, to: number, steps = 48) =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const a = from + ((to - from) * i) / steps;
        return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number];
      });

    const layer = (name: string) => this.el('g', { class: name }, svg);
    const grid = layer('grid');
    const rings = layer('rings');
    const court = layer('court');
    const links = layer('links');
    const trackLayer = layer('track');
    const dots = layer('dots');
    const labels = layer('labels');

    // --- grille : des carrés de 5 pieds sur la moitié de la largeur du terrain, centrée sur le panier
    // elle apparaît du panier vers l'extérieur, ligne après ligne
    for (let x = -125; x <= 125; x += 50) this.draw(grid, path([[x, -297.5], [x, 302.5]]), START + 0.1 + Math.abs(x) * 0.002, 'fade', 1.8);
    for (let y = -297.5; y <= 302.5; y += 50) this.draw(grid, path([[-125, y], [125, y]]), START + 0.1 + Math.abs(y) * 0.002, 'fade', 1.8);

    // --- cercles de distance autour du panier, en entier (ils habillent le fond), avec leur étiquette (5 ft, 10 ft…)
    RINGS.forEach((r, i) => {
      // du plus petit au plus grand ; les grands mettent plus longtemps (même vitesse de trait)
      this.draw(rings, path(arc(0, 0, r, 0, Math.PI * 2, 96)), START + i * 0.15, 'draw', 1.4 + r * 0.004);
      if (r <= 250) {
        // en haut à gauche du cercle, côté terrain, comme sur un plan
        const [lx, ly] = at(r * Math.SQRT1_2, r * Math.SQRT1_2);
        this.text(rings, `${r / 10} FT`, lx - 3, ly - 3, 'ring-label', START + 0.9 + i * 0.12, 'end');
      }
    });

    // --- la raquette et la ligne à 3 points
    const courtLines: [number, number][][] = [
      [[-250, -47.5], [250, -47.5]], // ligne de fond
      [[-80, -47.5], [-80, 142.5], [80, 142.5], [80, -47.5]], // raquette
      arc(0, 142.5, 60, 0, Math.PI, 40), // demi-cercle des lancers francs
      arc(0, 0, 40, 0, Math.PI), // zone restrictive
      [[-30, -7.5], [30, -7.5]], // planche
      arc(0, 0, 7.5, 0, Math.PI * 2, 24), // cercle
      [[-220, -47.5], [-220, 89.5]],
      [[220, -47.5], [220, 89.5]],
      arc(0, 0, 237.5, Math.acos(220 / 237.5), Math.PI - Math.acos(220 / 237.5), 72), // ligne à 3 points
    ];
    courtLines.forEach((points, i) => this.draw(court, path(points), START + 0.5 + i * 0.09 + random(i, 5) * 0.12, 'draw', 1.3 + random(i, 6) * 0.5));

    // --- les actions du match, dans l'ordre
    const ordered = [...game.actions].sort((a, b) => a.id - b.id);
    this.actions = ordered.map((action) => {
      const [x, y] = at(action.x, action.y);
      return { action, x, y };
    });
    this.track = this.el('path', { d: `M${this.actions.map((a) => `${a.x.toFixed(1)} ${a.y.toFixed(1)}`).join('L')}` }, trackLayer) as SVGPathElement;
    // longueur du tracé jusqu'à chaque action, pour le dessiner au rythme des points
    let total = 0;
    this.trackStops = this.actions.map((a, i) => {
      if (i) total += Math.hypot(a.x - this.actions[i - 1].x, a.y - this.actions[i - 1].y);
      return total;
    });
    this.track.style.strokeDasharray = `${total + 1} ${total + 1}`;
    this.track.style.strokeDashoffset = `${total + 1}`;

    this.actions.forEach(({ action, x, y }, i) => {
      const g = this.el('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(0)` }, dots);
      if (action.kind === 'block') {
        this.el('circle', { r: 2.6, class: 'block' }, g);
        this.el('circle', { r: 8, class: 'halo' }, g);
      } else if (action.made) {
        this.el('circle', { r: action.three ? 6.5 : 4.5, class: 'made' }, g);
      } else {
        this.el('circle', { r: 2.8, class: 'miss' }, g);
      }
      // lentement au début et à la fin, plus serré au milieu, avec un peu d'irrégularité
      const n = Math.max(1, this.actions.length - 1);
      const at = ACTIONS_AT + ACTIONS_SPAN * easeInOut(i / n) * 0.96 + random(i, 9) * ACTIONS_SPAN * 0.04;
      this.actionTimes[i] = at;
      this.items.push({ el: g, kind: 'pop', at, length: 0 });

      // les paniers et les contres sont reliés au logo : le trait part du point et file vers le cœur du logo,
      // le masque le coupe au contour, comme s'il s'y branchait
      if (action.made) {
        const spread = (random(action.id, 7, 1) - 0.5) * layout.side * 0.3;
        const tx = layout.x + spread * 0.4;
        const ty = layout.y + spread;
        this.draw(links, `M${x.toFixed(1)} ${y.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}`, at + LINK_DELAY, 'draw', 1.3);
      }
    });

    // --- étiquettes sur quelques actions marquantes, et sur le panier
    const longest = ordered.filter((a) => a.three && a.made).sort((a, b) => b.dist - a.dist)[0];
    const block = ordered.find((a) => a.kind === 'block');
    const marked: [Action | undefined, string, string, -1 | 1][] = [
      [longest, `${longest?.dist} FT · 3PT`, `Q${longest?.period} ${longest?.clock}`, -1],
      [block, 'BLOCK', `Q${block?.period} ${block?.clock}`, 1], // sous le panier : l'étiquette part vers le bas
    ];
    marked.forEach(([action, top, bottom, dir], i) => {
      const spot = this.actions.find((a) => a.action === action);
      if (spot) this.label(labels, spot.x, spot.y, top, bottom, LABELS_AT + i * 0.25, false, dir);
    });

    // --- le bouton « extract the evidence », en haut à gauche du terrain, relié au demi-cercle des 25 pieds
    if (this.button) {
      const button = this.button;
      // largeur figée sur le texte complet : le brouillage (police proportionnelle) ne la fait pas varier
      const caption = button.querySelector<HTMLElement>('[data-caption]');
      if (caption) {
        caption.textContent = caption.dataset.caption ?? '';
        caption.style.width = '';
        caption.style.width = `${caption.offsetWidth}px`;
      }
      const w = caption?.offsetWidth ?? button.offsetWidth;
      const h = caption?.offsetHeight ?? button.offsetHeight;
      // le point d'accroche : sur un demi-cercle de distance (25 pieds, sinon 15), le premier (en partant du haut)
      // qui laisse la place au bouton tout près, à gauche ou à droite, au-dessus ou au-dessous,
      // dans la zone du logo (pas sur le texte) et sans toucher le logo
      const logoLeft = layout.x - layout.side * 0.42;
      const fits = (l: number, t: number) => l >= margin && l + w <= logoLeft - 12 && t >= frame.top && t + h <= frame.bottom;
      // à défaut (écran étroit, le logo prend toute la largeur) : en haut à gauche, accroché au point
      // des cercles de distance le plus proche
      let left = margin;
      let top = frame.top;
      let anchorX = 0;
      let anchorY = 0;
      let nearest = Infinity;
      for (const r of RINGS) for (let a = 0; a < Math.PI * 2; a += 0.05) {
        const [px, py] = at(r * Math.cos(a), r * Math.sin(a));
        const d = Math.hypot(px - (left + w / 2), py - (top + h));
        if (py > top + h + 12 && px > margin && px < width - margin && d < nearest) {
          nearest = d;
          [anchorX, anchorY] = [px, py];
        }
      }
      search: for (const r of [250, 150]) {
        for (let a = 0.6; a < 2.8; a += 0.05) {
          const [px, py] = at(r * Math.cos(a), r * Math.sin(a));
          const above = py - h - 28;
          const below = py + 28;
          for (const [l, t] of [
            [px - w - 24, a < Math.PI / 2 ? above : below],
            [px + 24, a < Math.PI / 2 ? above : below],
            [px - w - 24, a < Math.PI / 2 ? below : above],
            [px + 24, a < Math.PI / 2 ? below : above],
          ]) {
            if (fits(l, t)) {
              left = l;
              top = t;
              [anchorX, anchorY] = [px, py];
              break search;
            }
          }
        }
      }
      left = Math.max(margin, Math.min(left, width - w - margin));
      top = Math.max(frame.top, Math.min(top, frame.bottom - h));
      button.style.left = `${left.toFixed(1)}px`;
      button.style.top = `${top.toFixed(1)}px`;
      // le trait part du coin du bouton le plus proche du point d'accroche
      const cornerX = left + w <= anchorX ? left + w : left;
      const cornerY = top + h <= anchorY ? top + h : top;
      const lead = this.el('path', { d: `M${cornerX.toFixed(1)} ${cornerY.toFixed(1)}L${anchorX.toFixed(1)} ${anchorY.toFixed(1)}` }, labels);
      lead.style.opacity = '0';
      this.items.push({ el: lead, kind: 'fade', at: BUTTON_AT + 0.2, length: 0 });
      this.el('circle', { cx: anchorX.toFixed(1), cy: anchorY.toFixed(1), r: 1.8, class: 'block' }, labels);
      if (caption) this.items.push({ el: caption, kind: 'text', at: BUTTON_AT + 0.15, length: 0, text: caption.dataset.caption ?? '', seed: 99, shown: '' });
    }

    // --- le curseur de suivi : un cadre qui passe d'une action à l'autre, avec sa lecture
    this.cursor = this.el('g', { class: 'cursor', opacity: 0 }, labels) as SVGGElement;
    const s = 9;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.el('path', { d: `M${sx * s} ${sy * (s - 4)}V${sy * s}H${sx * (s - 4)}` }, this.cursor);
    }
    this.readout = this.el('text', { x: -s - 5, y: -s - 3, class: 'readout', 'text-anchor': 'end' }, this.cursor) as SVGTextElement;

    this.lastTime = -1;
  }

  /** Avance l'animation au temps `t` de l'intro (déterministe : même image pour le même temps). */
  update(t: number): void {
    if (t === this.lastTime) return;
    this.lastTime = t;
    this.svg.style.opacity = String(OPACITY * easeInOut(clamp01((t - START) / 0.8)));
    if (this.button) {
      // il monte un peu en apparaissant, en même temps que le texte de la page
      const v = easeInOut(clamp01((t - BUTTON_AT) / 1.1));
      this.button.style.opacity = String(v);
      this.button.style.transform = v < 1 ? `translateY(${((1 - v) * 8).toFixed(2)}px)` : '';
      this.button.style.visibility = v > 0 ? 'visible' : 'hidden';
    }

    for (const item of this.items) {
      const local = t - item.at;
      if (item.kind === 'draw') {
        const v = easeOut(clamp01(local / (item.duration ?? DRAW)));
        if (v !== item.value) {
          item.el.style.strokeDashoffset = String(1 - v);
          item.value = v;
        }
      } else if (item.kind === 'fade') {
        const v = easeInOut(clamp01(local / (item.duration ?? FADE)));
        if (v !== item.value) {
          item.el.style.opacity = String(v);
          item.value = v;
        }
      } else if (item.kind === 'pop') {
        const v = clamp01(local / (item.duration ?? POP));
        if (v !== item.value) {
          const scale = v === 0 ? 0 : easeOutBack(v);
          item.el.setAttribute('transform', item.el.getAttribute('transform')!.replace(/scale\([^)]*\)/, `scale(${scale.toFixed(3)})`));
          item.value = v;
        }
      } else if (item.text !== undefined) {
        const text = scrambleIn(item.text, local, item.duration ?? 0.8, item.seed ?? 1);
        if (text !== item.shown) {
          item.el.textContent = text;
          item.shown = text;
        }
        item.value = local > 0 ? 1 : 0;
      }
    }

    // le tracé suit les points au fur et à mesure qu'ils apparaissent, en douceur d'un point à l'autre
    if (this.track && this.actions.length) {
      const times = this.actionTimes;
      const total = this.trackStops[this.trackStops.length - 1] + 1;
      let drawn = -1;
      if (t >= times[times.length - 1]) drawn = this.trackStops[this.trackStops.length - 1];
      else if (t >= times[0]) {
        let i = 0;
        while (i < times.length - 2 && t >= times[i + 1]) i++;
        const f = easeInOut(clamp01((t - times[i]) / Math.max(1e-3, times[i + 1] - times[i])));
        drawn = this.trackStops[i] + (this.trackStops[i + 1] - this.trackStops[i]) * f;
      }
      this.track.style.strokeDashoffset = String(drawn < 0 ? total : Math.max(0, total - drawn));
    }

    this.updateCursor(t);
  }

  private updateCursor(t: number): void {
    if (!this.cursor || !this.readout || !this.actions.length) return;
    const local = t - CURSOR_AT;
    if (local < 0) {
      this.cursor.setAttribute('opacity', '0');
      return;
    }
    const step = Math.floor(local / CURSOR_STEP);
    const n = this.actions.length;
    const current = this.actions[step % n];
    const previous = this.actions[(step - 1 + n) % n];
    const m = step === 0 ? 1 : easeInOut(clamp01((local - step * CURSOR_STEP) / CURSOR_MOVE));
    const x = previous.x + (current.x - previous.x) * m;
    const y = previous.y + (current.y - previous.y) * m;
    this.cursor.setAttribute('opacity', String(clamp01(local / 0.4)));
    this.cursor.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);

    const a = current.action;
    const result = a.kind === 'block' ? 'BLK' : a.made ? 'IN' : 'OUT';
    const text = `#${String((step % n) + 1).padStart(2, '0')} Q${a.period} ${a.clock} · ${a.label} · ${a.dist} FT · ${result}`;
    const shown = scrambleIn(text, local - step * CURSOR_STEP - CURSOR_MOVE * 0.6, 0.5, step + 3);
    if (shown !== this.readoutShown) {
      this.readout.textContent = shown;
      this.readoutShown = shown;
    }
  }

  // --- petites aides de construction

  private el(tag: string, attrs: Record<string, string | number>, parent: Element): SVGElement {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    parent.appendChild(node);
    return node;
  }

  /** un trait qui se dessine (pathLength = 1 : le tiret couvre tout le trait, on fait glisser son décalage) */
  private draw(parent: Element, d: string, at: number, kind: 'draw' | 'fade' = 'draw', duration?: number): void {
    const node = this.el('path', kind === 'draw' ? { d, pathLength: 1 } : { d }, parent);
    if (kind === 'draw') {
      node.style.strokeDasharray = '1 1';
      node.style.strokeDashoffset = '1';
    } else {
      node.style.opacity = '0';
    }
    this.items.push({ el: node, kind, at, length: 1, duration });
  }

  private text(parent: Element, text: string, x: number, y: number, cls: string, at: number, anchor = 'start'): SVGTextElement {
    const node = this.el('text', { x: x.toFixed(1), y: y.toFixed(1), class: cls, 'text-anchor': anchor }, parent) as SVGTextElement;
    this.items.push({ el: node, kind: 'text', at, length: 0, text, seed: this.items.length + 1, shown: '' });
    return node;
  }

  /** étiquette façon plan : un trait de rappel, le titre au-dessus d'un soulignement, la valeur dessous */
  private label(parent: Element, x: number, y: number, top: string, bottom: string, at: number, strong = false, dir: -1 | 1 = -1): void {
    const g = this.el('g', { class: strong ? 'label strong' : 'label' }, parent);
    // dir : -1 l'étiquette part en haut à gauche du point, 1 en bas à gauche
    const ex = x - 14 - (dir > 0 ? 18 : 0);
    const ey = y + dir * (dir > 0 ? 34 : 14);
    const width = Math.max(top.length, bottom.length) * 5.6;
    const lead = this.el('path', { d: `M${x.toFixed(1)} ${y.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}H${(ex - width).toFixed(1)}` }, g);
    lead.style.opacity = '0';
    this.items.push({ el: lead, kind: 'fade', at, length: 0 });
    this.text(g, top, ex, ey - 3.5, 'label-top', at + 0.1, 'end');
    this.text(g, bottom, ex, ey + 9, 'label-bottom', at + 0.2, 'end');
  }
}
