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

/** les cinq classes du modèle, de la plus humaine à la moins humaine */
export const tiers = [
  null,
  { n: 'I', name: 'Observation', stamp: 'Observed', tag: 'Behaviour compatible with a human' },
  { n: 'II', name: 'Anomaly', stamp: 'Anomaly', tag: 'Less than 1 chance in 100' },
  { n: 'III', name: 'Phenomenon', stamp: 'Phenomenon', tag: 'Less than 1 chance in 1,000' },
  { n: 'IV', name: 'Encounter', stamp: 'Encounter', tag: 'Less than 1 chance in 100,000' },
  { n: 'V', name: 'Off the chart', stamp: 'Contact confirmed', tag: 'Beyond what the model can measure' },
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

export const dotted = (date: string) => date.split('-').reverse().join('.');
export const number = (p: Poster) => String(p.no).padStart(3, '0');
export const signed = (v: number) => `${v >= 0 ? '+' : '−'}${en(Math.abs(v), 1)}`;
export const matchup = (p: Poster) => `${p.home ? 'vs' : '@'} ${p.opponent}`;
export const result = (p: Poster) => (p.result ? `${p.result} ${p.score[0]}–${p.score[1]}` : '');

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * La lecture d'un poster (à côté du poster en grand), en HTML : écrite au chargement par le serveur
 * pour le dernier match, puis par la page quand on en choisit un autre.
 * @param at sa place parmi les posters visibles, `count` leur nombre (pour précédent / suivant)
 */
export function readingHtml(p: Poster, at: number, count: number): string {
  const tier = tierOf(p);
  const rows: [string, string][] = [
    ['Date', dotted(p.date)],
    ['Match', `${matchup(p)} ${result(p)}`],
    ['Season', p.season],
    ['Minutes', String(p.min)],
    ['Line', `${p.pts} pts · ${p.reb} reb · ${p.ast} ast · ${p.blk} blk`],
    ['Shooting', `${p.fgm}/${p.fga} FG`],
    ['Offense vs expected', `${signed(p.att)} pts`],
    ['Defense vs expected', `${signed(p.dfn)} pts`],
    ['Human probability', percent(p.pHuman)],
    ['Odds', oneIn(p.pHuman)],
  ];
  return `
    <div class="r-no">[N°${number(p)} / ${String(total).padStart(3, '0')}]${p.no === latest.no ? ' · Last game' : ''}</div>
    <p class="r-title">Class ${tier.n} — ${escape(tier.name)}. ${escape(tier.tag)}.</p>
    <dl>${rows.map(([k, v]) => `<dt>${escape(k)}</dt><dd>${escape(v)}</dd>`).join('')}</dl>
    <div class="r-nav">
      <button type="button" data-step="-1" ${at <= 0 ? 'disabled' : ''}>← Newer</button>
      <button type="button" data-step="1" ${at < 0 || at >= count - 1 ? 'disabled' : ''}>Older →</button>
    </div>`;
}
