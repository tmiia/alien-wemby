import data from '../data/posters.json';

/**
 * Les posters de la page evidence : une pièce à conviction par match (les cartes du v1, exportées par
 * v1-poc/export_posters.py). Classes, formats et textes, partagés par le poster et la page.
 */

export type Poster = (typeof data.posters)[number];

export const posters: Poster[] = data.posters;
export const total = data.total;
export const photoSizes: Record<string, number[]> = data.photos;

/** le dernier match : le poster affiché en premier */
export const latest = posters.reduce((a, b) => (b.date > a.date ? b : a));

/** les posters affichés par la page evidence : les derniers matchs, du plus récent au plus ancien */
export const RECENT = 20;
export const recent = [...posters].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RECENT);

/** les cinq classes du modèle, de la plus humaine à la moins humaine (de « Human » à « Alien ») */
export const tiers = [
  null,
  { n: 'I', name: 'Human', tag: 'Behaviour compatible with a human' },
  { n: 'II', name: 'Suspicious', tag: 'Less than 1 chance in 100' },
  { n: 'III', name: 'Strange', tag: 'Less than 1 chance in 1,000' },
  { n: 'IV', name: 'Unreal', tag: 'Less than 1 chance in 100,000' },
  { n: 'V', name: 'Alien', tag: 'Beyond what the model can measure' },
] as const;

export const tierOf = (p: Poster) => tiers[p.tier]!;

/** en dessous : au-delà de ce que le modèle sait mesurer */
const P_FLOOR = 6e-7;

const en = (x: number, digits = 0) => x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** probabilité qu'un grand humain fasse aussi bien ce soir-là, en % */
export function percent(p: number): string {
  if (p <= P_FLOOR) return '< 0.0001 %';
  const v = p * 100;
  if (v >= 1) return `${en(v, 1)} %`;
  return `${en(v, Math.min(6, Math.max(2, 1 - Math.floor(Math.log10(v)))))} %`;
}

/** la même chose en « 1 chance sur … » */
export const oneIn = (p: number) => (p <= P_FLOOR ? '1 in 1,000,000+' : `1 in ${en(Math.round(1 / p))}`);

/** les franchises : le poster écrit l'adversaire en entier */
const TEAMS: Record<string, string> = {
  ATL: 'Hawks', BOS: 'Celtics', BKN: 'Nets', CHA: 'Hornets', CHI: 'Bulls', CLE: 'Cavaliers', DAL: 'Mavericks',
  DEN: 'Nuggets', DET: 'Pistons', GSW: 'Warriors', HOU: 'Rockets', IND: 'Pacers', LAC: 'Clippers', LAL: 'Lakers',
  MEM: 'Grizzlies', MIA: 'Heat', MIL: 'Bucks', MIN: 'Timberwolves', NOP: 'Pelicans', NYK: 'Knicks', OKC: 'Thunder',
  ORL: 'Magic', PHI: '76ers', PHX: 'Suns', POR: 'Trail Blazers', SAC: 'Kings', SAS: 'Spurs', TOR: 'Raptors',
  UTA: 'Jazz', WAS: 'Wizards',
};
export const teamName = (code: string) => TEAMS[code] ?? code;

export const dotted = (date: string) => date.split('-').reverse().join('.');
export const number = (p: Poster) => String(p.no).padStart(3, '0');
export const signed = (v: number) => `${v >= 0 ? '+' : '−'}${en(Math.abs(v), 1)}`;
export const matchup = (p: Poster) => `${p.home ? 'vs' : '@'} ${p.opponent}`;
export const result = (p: Poster) => (p.result ? `${p.result} ${p.score[0]}–${p.score[1]}` : '');

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** « vs Raptors » à domicile, « at Trail Blazers » à l'extérieur */
const versus = (p: Poster) => `${p.home ? 'vs' : 'at'} ${teamName(p.opponent)}`;

/**
 * La lecture d'un poster ouvert (à côté du poster en grand), en HTML, sur une grille : le match ; une phrase pleine
 * largeur pour la démarche et le verdict ; puis de petits blocs, deux par ligne, pour lire l'image ([VIOLET], [BLUE]…).
 * Peu de texte, de l'air autour.
 * @param at sa place parmi les posters visibles, `count` leur nombre (pour précédent / suivant)
 */
export function readingHtml(p: Poster, at: number, count: number): string {
  const odds = p.tier === 5 ? 'no human big in the data comes close' : `a human big does this ${oneIn(p.pHuman).replace('1 in', '1 night in')}`;
  const blocks: [string, string][] = [
    ['Violet', 'His shots, pooled where he took them. Makes weigh more, and more the farther out.'],
    ['Blue', 'His defense: every block, and the shots he contested that missed.'],
    ['White', 'Each make (dot) and block (ring), on a half court seen from above.'],
  ];
  if (p.tier === 5) blocks.push(['Beam', 'Class V. Beyond what the model can measure.']);
  return `
    <h2 class="r-title">Spurs ${escape(versus(p))}</h2>
    <p class="r-sub"><span>${p.result ? `${p.result === 'W' ? 'Won' : 'Lost'} ${p.score[0]}–${p.score[1]}` : ''}</span><span>${p.pts} pts · ${p.reb} reb · ${p.blk} blk</span></p>

    <p class="r-lead">We taught an AI what a human 7-footer looks like, then showed it Victor Wembanyama.
      Tonight, ${escape(odds)}.</p>

    <h3 class="r-head">[EXPLAINED]</h3>
    <div class="r-grid">
      ${blocks.map(([k, text]) => `<div><p class="r-label">[${k.toUpperCase()}]</p><p>${escape(text)}</p></div>`).join('')}
    </div>

    <div class="r-nav">
      <button type="button" data-step="-1" ${at <= 0 ? 'disabled' : ''}>← Newer</button>
      <button type="button" data-step="1" ${at < 0 || at >= count - 1 ? 'disabled' : ''}>Older →</button>
    </div>`;
}
