import { dotted, oneIn, percent, signed, tierOf, total, type Poster } from '../content/posters';

/**
 * La mise en page d'un poster, façon affiche street / éditoriale : papier gris clair, tout en noir et blanc,
 * typographie en gros dans des cases à filets ; un seul élément en couleur, le cadre au milieu, où le shader
 * montre le match (ses tirs, ses contres), avec ou sans la photo.
 *
 * Hiérarchie : le match (SPURS vs RAPTORS), puis la ligne de Wembanyama, puis la probabilité qu'un humain l'ait fait ;
 * la date, la classe, le numéro restent en petit.
 *
 * Tout est dessiné dans un canevas de W × H (les proportions du poster) : l'encre sur fond transparent (les cases du bas
 * en papier plein). Le shader du poster pose le papier, le cadre, puis ce canevas.
 */

export const W = 1024;
export const H = 1430;
const M = 44;

/** le papier du poster (le shader utilise la même teinte) */
export const PAPER = [237, 237, 235] as const;
const INK = '#121212';

/**
 * le cadre du shader, en pixels du canevas : horizontal (3:2), le demi-terrain vu d'en haut, le panier en bas ;
 * la lave est calculée à ses proportions (voir courtLava)
 */
export const FRAME = { x: 102, y: 384, w: 820, h: Math.round(820 / 1.5) };
/** le cadre en coordonnées de texture (origine en bas à gauche, comme le shader) */
export const FRAME_UV = [FRAME.x / W, 1 - (FRAME.y + FRAME.h) / H, FRAME.w / W, FRAME.h / H] as const;
/** proportions du cadre (largeur / hauteur) */
export const FRAME_ASPECT = FRAME.w / FRAME.h;

/** les franchises : le poster écrit l'adversaire en entier */
const TEAMS: Record<string, string> = {
  ATL: 'Hawks', BOS: 'Celtics', BKN: 'Nets', CHA: 'Hornets', CHI: 'Bulls', CLE: 'Cavaliers', DAL: 'Mavericks',
  DEN: 'Nuggets', DET: 'Pistons', GSW: 'Warriors', HOU: 'Rockets', IND: 'Pacers', LAC: 'Clippers', LAL: 'Lakers',
  MEM: 'Grizzlies', MIA: 'Heat', MIL: 'Bucks', MIN: 'Timberwolves', NOP: 'Pelicans', NYK: 'Knicks', OKC: 'Thunder',
  ORL: 'Magic', PHI: '76ers', PHX: 'Suns', POR: 'Trail Blazers', SAC: 'Kings', SAS: 'Spurs', TOR: 'Raptors',
  UTA: 'Jazz', WAS: 'Wizards',
};
export const teamName = (code: string) => TEAMS[code] ?? code;

// les voix de l'affiche (polices chargées par la page)
const WIDE = (size: number) => `900 ${size}px "Archivo", sans-serif`; // capitales larges et grasses (avec fontStretch)
const BOLD = (size: number) => `800 ${size}px "Archivo", sans-serif`;
const SCRIPT = (size: number) => `400 ${size}px "Homemade Apple", cursive`; // l'écriture au marqueur
const MONO = (size: number, weight = 400) => `${weight} ${size}px "IBM Plex Mono", monospace`;

/** les polices du poster, à attendre avant de dessiner */
export const FONTS = [WIDE(40), BOLD(40), SCRIPT(40), MONO(40), MONO(40, 600)];

type Ctx = CanvasRenderingContext2D;

/** la plus grande taille (≤ max) à laquelle le texte tient dans la largeur */
function fit(x: Ctx, text: string, font: (size: number) => string, width: number, max: number): number {
  x.font = font(max);
  const w = x.measureText(text).width;
  return w <= width ? max : Math.floor((max * width) / w);
}

/** capitales larges : Archivo poussé à sa largeur maximale */
function wide(x: Ctx, on: boolean): void {
  x.fontStretch = on ? 'expanded' : 'normal';
  x.letterSpacing = on ? '-1px' : '0px';
}

function rule(x: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  x.beginPath();
  x.moveTo(x0, y0);
  x.lineTo(x1, y1);
  x.stroke();
}

/** un texte qui court verticalement dans une marge */
function vertical(x: Ctx, text: string, cx: number, cy: number, font: string, down = true): void {
  x.save();
  x.translate(cx, cy);
  x.rotate(down ? Math.PI / 2 : -Math.PI / 2);
  x.font = font;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 0, 0);
  x.restore();
}

/** un chiffre en très gros, suivi de son unité en petit, posés sur la même ligne */
function figure(x: Ctx, value: string, unit: string, x0: number, x1: number, base: number, max: number): void {
  wide(x, true);
  x.font = BOLD(30);
  const unitW = x.measureText(unit).width;
  const size = fit(x, value, WIDE, x1 - x0 - 36 - unitW, max);
  x.font = WIDE(size);
  x.fillText(value, x0, base);
  const w = x.measureText(value).width;
  wide(x, false);
  x.font = BOLD(30);
  x.fillText(unit, x0 + w + 12, base);
}

/** Dessine la mise en page d'un poster. */
export function posterLabel(p: Poster): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const x = canvas.getContext('2d')!;
  const tier = tierOf(p);
  const paper = `rgb(${PAPER.join(',')})`;
  x.fillStyle = x.strokeStyle = INK;
  x.lineWidth = 3;

  // ---- en haut : le match, dans une grille de cases
  const top = M;
  const mid = 176;
  const end = 304;
  x.strokeRect(M, top, W - 2 * M, end - top);
  rule(x, M, mid, W - M, mid);
  rule(x, 700, top, 700, mid);
  rule(x, 330, mid, 330, end);

  wide(x, true);
  let size = fit(x, 'SPURS', WIDE, 700 - M - 30, 150);
  x.font = WIDE(size);
  x.fillText('SPURS', M + 14, mid - 16);
  const opponent = teamName(p.opponent).toUpperCase();
  size = fit(x, opponent, WIDE, W - M - 330 - 30, 150);
  x.font = WIDE(size);
  x.textAlign = 'right';
  x.fillText(opponent, W - M - 14, end - 16);
  x.textAlign = 'left';
  wide(x, false);

  // « vs » (à domicile) ou « at » (à l'extérieur), au marqueur, qui déborde de sa case
  x.save();
  x.translate(842, 132);
  x.rotate(-0.09);
  x.font = SCRIPT(104);
  x.textAlign = 'center';
  x.fillText(p.home ? 'vs' : 'at', 0, 0);
  x.restore();
  // la date, à la main, dans la petite case
  x.save();
  x.translate(M + 22, 262);
  x.rotate(-0.06);
  x.font = SCRIPT(fit(x, dotted(p.date), SCRIPT, 330 - M - 40, 46));
  x.fillText(dotted(p.date), 0, 0);
  x.restore();

  // sous la grille : la phrase de la classe et le résultat, en capitales grasses, de part et d'autre
  const tag = `${tier.tag.toUpperCase()}.`;
  x.font = BOLD(fit(x, tag, BOLD, 600, 26));
  x.fillText(tag, M, 348);
  if (p.result) {
    x.font = BOLD(26);
    x.textAlign = 'right';
    x.fillText(`${p.result === 'W' ? 'WIN' : 'LOSS'} ${p.score[0]}–${p.score[1]}${p.home ? '' : ' AWAY'}.`, W - M, 348);
    x.textAlign = 'left';
  }

  // ---- le cadre : le shader y peint le match sur le terrain ; on y pointe la donnée brute, en blanc
  x.save();
  x.beginPath();
  x.rect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
  x.clip();
  // même projection que le shader : (a, b) en dixièmes de pied, le cercle en (0, 0), 1 = 50 pieds dans les deux sens
  const X = (a: number) => FRAME.x + ((a + 250) / 500) * FRAME.w;
  const Y = (b: number) => FRAME.y + (1 - ((b + 50) / 500) * FRAME_ASPECT) * FRAME.h;
  x.fillStyle = 'rgba(255,255,255,.9)';
  for (const [a, b] of p.made) {
    x.beginPath();
    x.arc(X(a), Y(b), 5, 0, 7);
    x.fill();
  }
  x.strokeStyle = 'rgba(255,255,255,.95)';
  x.lineWidth = 3;
  for (const [a, b] of p.blocks) {
    x.beginPath();
    x.arc(X(a), Y(b), 14, 0, 7);
    x.stroke();
  }
  x.restore();
  x.fillStyle = x.strokeStyle = INK;

  // la légende de lecture, sous le cadre
  x.font = MONO(16, 600);
  const legend = FRAME.y + FRAME.h + 30;
  x.fillText(`FIG. ${String(p.no).padStart(3, '0')} — HALF COURT, ${p.fgm}/${p.fga} FG`, FRAME.x, legend);
  x.textAlign = 'right';
  x.fillText(`● MADE   ○ BLOCKED   OFF ${signed(p.att)} · DEF ${signed(p.dfn)}`, FRAME.x + FRAME.w, legend);
  x.textAlign = 'left';

  // ---- les marges : la classe (à gauche), la ville et la saison (à droite), à la verticale
  const left = (M + FRAME.x) / 2;
  const right = (FRAME.x + FRAME.w + W - M) / 2;
  vertical(x, `CLASS ${tier.n} — ${tier.name.toUpperCase()}   ${'●'.repeat(p.tier)}${'○'.repeat(5 - p.tier)}`, left, FRAME.y + FRAME.h / 2, MONO(16, 600), false);
  vertical(x, 'San Antonio', right, FRAME.y + 270, SCRIPT(24));
  vertical(x, p.season, right, FRAME.y + FRAME.h - 70, MONO(16, 600));

  // ---- en bas : la ligne de Wembanyama, puis la probabilité humaine
  const r0 = 992;
  const r1 = 1146;
  const r2 = 1366;
  x.fillStyle = paper;
  x.fillRect(M, r0, W - 2 * M, r2 - r0);
  x.fillStyle = INK;
  x.lineWidth = 3;
  x.strokeRect(M, r0, W - 2 * M, r2 - r0);
  rule(x, M, r1, W - M, r1);
  rule(x, 356, r0, 356, r1);
  rule(x, 668, r0, 668, r1);
  rule(x, 600, r1, 600, r2);

  figure(x, String(p.pts), 'PTS', M + 14, 356, r1 - 22, 120);
  figure(x, String(p.reb), 'REB', 356 + 14, 668, r1 - 22, 120);
  figure(x, String(p.blk), 'BLK', 668 + 14, W - M, r1 - 22, 120);

  x.font = MONO(17, 600);
  x.fillText('HUMAN PROBABILITY', M + 14, r1 + 30);
  x.fillText('ODDS', 600 + 14, r1 + 30);
  wide(x, true);
  const pct = percent(p.pHuman);
  x.font = WIDE(fit(x, pct, WIDE, 600 - M - 30, 132));
  x.fillText(pct, M + 14, r2 - 26);
  wide(x, false);
  const odds = oneIn(p.pHuman);
  x.save();
  x.translate(600 + 30, r2 - 60);
  x.rotate(-0.05);
  x.font = SCRIPT(fit(x, odds, SCRIPT, W - M - 600 - 60, 56));
  x.fillText(odds, 0, 0);
  x.restore();

  // ---- le pied : les références, en petit
  x.font = MONO(16, 600);
  const foot = H - 22;
  x.fillText('ALIEN · DOSSIER W-01', M, foot);
  x.textAlign = 'center';
  x.fillText(`N° ${String(p.no).padStart(3, '0')} / ${String(total).padStart(3, '0')}`, W / 2, foot);
  x.textAlign = 'right';
  x.fillText(`${p.fgm}/${p.fga} FG · ${p.ast} AST · ${p.min} MIN`, W - M, foot);
  x.textAlign = 'left';
  return canvas;
}
