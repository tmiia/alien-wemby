// ALIEN — Dossier W-01
// Terminal CRT (canvas 2D -> shader CRT) + cartes à collectionner (shader "pellicule").
import * as THREE from 'three';

const D = window.DATA;
const P_FLOOR = 6e-7; // en dessous : au-delà de ce que le modèle sait mesurer

// ---------- formats ----------
const fr = (x, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
function pct(p) {
  if (p <= P_FLOOR) return '< 0,0001 %';
  const v = p * 100;
  if (v >= 1) return fr(v, 1) + ' %';
  const digits = Math.min(6, Math.max(2, 1 - Math.floor(Math.log10(v))));
  return fr(v, digits) + ' %';
}
const oneIn = p => (p <= P_FLOOR ? '1 / 1 000 000+' : '1 / ' + fr(Math.round(1 / p)));
const ddmmyy = s => { const [y, m, d] = s.split('-'); return `${d}.${m}.${y}`; };
const FIRST_DAY = new Date(D.games[0].d);
const dayNo = s => Math.round((new Date(s) - FIRST_DAY) / 864e5) + 1;

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

// ---------- terminal canvas ----------
const term = document.createElement('canvas');
const ctx = term.getContext('2d');
let TW = 1280, TH = 820;
function sizeTerm() {
  TH = 820; TW = Math.round(Math.min(1700, Math.max(900, TH * innerWidth / innerHeight)));
  term.width = TW; term.height = TH;
}
sizeTerm();
const termTex = new THREE.CanvasTexture(term);
termTex.minFilter = THREE.LinearFilter; termTex.generateMipmaps = false;

const crtScene = new THREE.Scene();
const crtCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const crtMat = new THREE.ShaderMaterial({
  uniforms: { tex: { value: termTex }, time: { value: 0 }, res: { value: new THREE.Vector2(TW, TH) }, alert: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tex; uniform float time; uniform vec2 res; uniform float alert;
    vec2 curve(vec2 uv){ uv = uv*2.-1.; vec2 o = abs(uv.yx)/vec2(5.5,4.5); uv += uv*o*o; return uv*.5+.5; }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    vec3 samp(vec2 uv){
      float ab = .0014 + alert*.004*(.5+.5*sin(time*40.));
      return vec3(texture2D(tex, uv+vec2(ab,0.)).r, texture2D(tex, uv).g, texture2D(tex, uv-vec2(ab,0.)).b);
    }
    void main(){
      vec2 uv = curve(vUv);
      if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.){ gl_FragColor = vec4(0.,0.,0.,1.); return; }
      // petit décrochage horizontal (instabilité du signal)
      float jit = step(.995, hash(vec2(floor(time*12.), 3.))) * (hash(vec2(floor(uv.y*40.), floor(time*12.)))-.5) * .012;
      uv.x += jit + alert*.003*sin(uv.y*80.+time*30.);
      vec3 c = samp(uv);
      // halo phosphore
      vec3 g = vec3(0.); float s = 0.;
      for(int i=-3;i<=3;i++){ for(int j=-2;j<=2;j++){ vec2 o = vec2(float(i),float(j))*vec2(2.2/res.x, 2.6/res.y);
        float w = exp(-float(i*i+j*j)*.18); g += texture2D(tex, uv+o).rgb*w; s += w; } }
      c += g/s*.9;
      // lignes de balayage + masque
      float sl = .78 + .22*sin(uv.y*res.y*3.14159);
      float m = .9 + .1*sin(gl_FragCoord.x*2.094);
      c *= sl*m;
      // barre roulante, scintillement, bruit
      c *= .94 + .06*smoothstep(.0,.08, abs(fract(uv.y - time*.07) - .5));
      c *= .97 + .03*sin(time*55.);
      c += (hash(uv*res + time) - .5) * .06;
      c += vec3(.0,.025,.012); // phosphore de fond
      // vignette
      vec2 v = uv*(1.-uv.yx); c *= pow(v.x*v.y*18., .28);
      c = mix(c, c*vec3(1.25,.55,.5), alert*.35);
      gl_FragColor = vec4(c, 1.);
    }`
});
crtScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), crtMat));

// coordonnées souris -> coordonnées du terminal (même courbure que le shader)
function toTerm(mx, my) {
  let x = mx / innerWidth * 2 - 1, y = (1 - my / innerHeight) * 2 - 1;
  const ox = Math.abs(y) / 5.5, oy = Math.abs(x) / 4.5;
  x += x * ox * ox; y += y * oy * oy;
  return [(x * .5 + .5) * TW, (1 - (y * .5 + .5)) * TH];
}

// ---------- palette terminal ----------
const C = { bg: '#010604', g: '#8dffb4', g2: '#3dff80', mid: '#24b85c', dim: '#0f5a2e', faint: '#0a3a1e', red: '#ff4a3d', amber: '#ffb347' };
const F = (s) => `${s}px VT323, monospace`;
function txt(s, x, y, size = 26, col = C.g, align = 'left') { ctx.font = F(size); ctx.fillStyle = col; ctx.textAlign = align; ctx.fillText(s, x, y); }
function wrap(s, maxW, size) {
  ctx.font = F(size); const out = []; let line = '';
  for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
let clickables = [];
function button(label, x, y, w, h, onClick, active = false) {
  clickables.push({ x, y, w, h, onClick });
  ctx.strokeStyle = active ? C.g : C.dim; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
  if (active) { ctx.fillStyle = C.g; ctx.fillRect(x, y, w, h); }
  txt(label, x + w / 2, y + h * .72, 24, active ? C.bg : C.mid, 'center');
}

// ---------- notes de l'agent (escalade) ----------
const NOTES = {
  calme: [
    "Match ordinaire. Le sujet se comporte comme un humain. Pour l'instant.",
    "Rien à signaler. Je note quand même sa façon de se déplacer : trop fluide pour sa taille.",
    "Probabilité humaine acceptable. Je reste en observation.",
    "Soirée calme. Le modèle le classe parmi les humains. Ça ne me rassure pas.",
    "Il a l'air fatigué ce soir. Presque normal. Presque.",
  ],
  ecart: [
    "Écart mesurable. Rien d'alarmant pris isolément.",
    "Il sort légèrement de la zone humaine. Je relance le calcul deux fois. Même résultat.",
    "Signal faible. Je commence à voir des motifs dans ses matchs.",
    "Le modèle tique. Je surligne la ligne dans le registre.",
  ],
  signal: [
    "Moins d'une chance sur cent. Je l'inscris au registre des anomalies.",
    "Encore un. Les autres géants ne font pas ça. Aucun.",
    "J'ai revu la séquence douze fois. Le contre part avant le tir.",
    "J'ai affiché sa carte de tirs au-dessus de mon bureau.",
    "Les collègues demandent pourquoi je suis encore là à 3 h. Je ne réponds pas.",
  ],
  improbable: [
    "Une chance sur {N}. J'ai demandé un second avis. On m'a conseillé de prendre des congés.",
    "Je ne dors plus beaucoup. Je regarde ses mains. Je compte ses foulées.",
    "Le modèle hésite. Moi, non.",
    "J'ai recalculé à la main. Le chiffre est juste. C'est le monde qui est faux.",
  ],
  hors: [
    "Une chance sur {N}. Ce n'est plus de la statistique. C'est un message.",
    "Le modèle ne sait plus mesurer. HORS CARTE. J'ai prévenu la hiérarchie. Pas de réponse.",
    "Il a regardé vers la caméra à la fin du match. J'ai eu l'impression qu'il me regardait, moi.",
    "Je ne suis plus sûr de rien, sauf d'une chose : il n'est pas d'ici.",
    "Ils disent que c'est un joueur de basket. Ils n'ont pas vu les chiffres.",
  ],
};
const EARLY = {
  bas: ["Premier jour de surveillance. Sujet calme. Rien de notable.", "Match ordinaire. Le dossier sera sans doute classé d'ici quelques semaines.", "Profil inhabituel, mais humain. Je note par principe."],
  haut: ["Une chance sur {N}. Probablement une erreur du modèle. Je relance le calcul demain.", "Valeur aberrante. Je fais vérifier les capteurs.", "Résultat étrange. Je préfère ne pas le signaler tout de suite."],
};
const LATE = [
  "Une chance sur {N}. J'ai arrêté d'en parler aux autres. Ils ne comprennent pas.",
  "Nouvelle saison. Il est encore moins humain que l'an dernier. Le modèle le confirme. Moi, je le savais.",
  "J'ai rêvé de la raquette cette nuit. Des lignes vertes partout.",
  "Une chance sur {N}. Je n'éteins plus l'écran.",
];
function noteFor(g, i) {
  const k = g.r >= 4.5 ? 'hors' : g.r >= 3 ? 'improbable' : g.r >= 2 ? 'signal' : g.r >= 1 ? 'ecart' : 'calme';
  let list = NOTES[k];
  if (i < 10) list = g.r >= 2 ? EARLY.haut : EARLY.bas;
  else if (g.s === '2026-27' && g.r >= 3) list = LATE.concat(NOTES[k]);
  return { k, s: list[(i * 7 + g.pts) % list.length].replace('{N}', oneIn(g.p).replace('1 / ', '')) };
}
const notes = D.games.map(noteFor);
const levelCol = k => ({ calme: C.dim, ecart: C.mid, signal: C.g2, improbable: C.g, hors: C.red })[k];

// ---------- état ----------
let state = 'boot', stateT = 0, tab = 1, sel = D.games.length - 1, trackMode = 'D';
let jScroll = 0, jTarget = 0, jAuto = true, scanSpeed = 1;
const wIdx = D.cohort.findIndex(c => c.w);
function go(s) { state = s; stateT = 0; }

// ---------- écrans ----------
const BOOT = [
  'DSAT — DIVISION DE SURVEILLANCE DES ANOMALIES TERRESTRES',
  'TERMINAL 07 // AGENT K. ██████   // ACCÈS NIVEAU 4',
  '',
  '> connexion au flux de données ............................ OK',
  `> chargement du modèle « HUMAIN » v3 ......................... OK`,
  `  appris sur ${fr(D.stats.human_games)} matchs de 30 géants (≥ 2,13 m), 2025-2027`,
  '> rapport d\'incident #NBA-0451 :',
  '  élément suspect signalé dans une ligue de basket nord-américaine.',
  '> protocole : scanner chaque joueur.',
  '  calculer sa PROBABILITÉ HUMAINE.',
  '',
];
function drawBoot(t) {
  const all = BOOT.join('\n'); const n = Math.floor(t * 70);
  const shown = all.slice(0, n).split('\n');
  shown.forEach((l, i) => txt(l, 70, 110 + i * 36, i < 2 ? 30 : 27, i < 2 ? C.g : C.mid));
  if (n >= all.length) {
    const blink = Math.floor(t * 2) % 2;
    if (blink) txt('[ ENTRÉE ] LANCER LE SCAN', 70, 110 + BOOT.length * 36 + 30, 32, C.g);
    clickables.push({ x: 0, y: 0, w: TW, h: TH, onClick: () => go('scan') });
  } else if (Math.floor(t * 4) % 2) ctx.fillStyle = C.g, ctx.fillRect(70 + ctx.measureText(shown[shown.length - 1]).width, 110 + (shown.length - 1) * 36 - 22, 14, 26);
}

const SCAN_A = 3.2, SCAN_STEP = .42;
function drawScan(t) {
  t *= scanSpeed;
  txt('SCAN DE LA LIGUE — PROBABILITÉ HUMAINE', 70, 80, 32, C.g);
  if (t < SCAN_A) {
    const k = Math.floor(t / SCAN_A * D.others.length);
    txt(`JOUEURS ANALYSÉS : ${Math.floor(t / SCAN_A * D.stats.players_scanned)} / ${D.stats.players_scanned}`, TW - 70, 80, 26, C.mid, 'right');
    for (let i = 0; i < 17; i++) {
      const j = k - i; if (j < 0) break;
      const a = 1 - i / 17;
      ctx.globalAlpha = a;
      txt(D.others[j].toUpperCase(), 70, 150 + i * 36, 26, C.mid);
      txt('.......... HUMAIN  ✓', TW - 70, 150 + i * 36, 26, C.dim, 'right');
      ctx.globalAlpha = 1;
    }
    return;
  }
  const tb = t - SCAN_A;
  txt('COHORTE PRIORITAIRE : GÉANTS ≥ 2,13 m — profil attaque + défense, match par match', 70, 122, 24, C.mid);
  txt('JOUEUR', 70, 165, 22, C.dim); txt('MATCHS', 520, 165, 22, C.dim); txt('P(HUMAIN) médiane', 640, 165, 22, C.dim); txt('STATUT', TW - 70, 165, 22, C.dim, 'right');
  const nShow = Math.min(D.cohort.length, Math.floor(tb / SCAN_STEP) + 1);
  const rowH = Math.min(24, (TH - 230) / D.cohort.length);
  for (let i = 0; i < nShow; i++) {
    const c = D.cohort[i], y = 195 + i * rowH;
    if (c.w) {
      const tw = tb - i * SCAN_STEP;
      const done = tw > 2.2;
      txt('VICTOR WEMBANYAMA', 70, y, 22, done ? C.red : C.g);
      txt(String(c.n), 520, y, 22, C.mid);
      const bw = TW - 640 - 330;
      if (!done) { const f = Math.random(); ctx.fillStyle = C.g; ctx.fillRect(640, y - 13, bw * f, 12); txt('ANALYSE' + '.'.repeat(Math.floor(tw * 4) % 4), TW - 70, y, 22, C.g, 'right'); }
      else {
        ctx.fillStyle = C.red; ctx.fillRect(640, y - 13, Math.max(3, bw * barOf(c.p)), 12);
        txt(pct(c.p), 640 + bw + 20, y, 22, C.red);
        if (Math.floor(tw * 5) % 2) txt('ANOMALIE', TW - 70, y, 22, C.red, 'right');
        if (tw > 4) go('alert');
      }
      continue;
    }
    const col = c.p < .1 ? C.amber : C.mid;
    txt(c.name.toUpperCase(), 70, y, 22, C.mid);
    txt(String(c.n), 520, y, 22, C.dim);
    const bw = TW - 640 - 330;
    ctx.fillStyle = C.faint; ctx.fillRect(640, y - 13, bw, 12);
    ctx.fillStyle = col; ctx.fillRect(640, y - 13, bw * barOf(c.p), 12);
    txt(pct(c.p), 640 + bw + 20, y, 22, col);
    txt(c.p < .1 ? 'À SURVEILLER' : 'HUMAIN', TW - 70, y, 22, col, 'right');
  }
  txt('[ ENTRÉE ] accélérer', TW - 70, TH - 30, 20, C.dim, 'right');
}
// barre : échelle log de 1e-3 à 0,5
const barOf = p => Math.max(0, Math.min(1, (Math.log10(Math.max(p, 1e-6)) + 3) / (Math.log10(.5) + 3)));

function drawAlert(t) {
  const fl = Math.floor(t * 6) % 2;
  ctx.fillStyle = fl ? '#2a0300' : C.bg; ctx.fillRect(0, 0, TW, TH);
  for (let y = 0; y < TH; y += 60) { ctx.fillStyle = 'rgba(255,60,40,.06)'; ctx.fillRect(0, y + (t * 120 % 60), TW, 22); }
  txt('⚠  ALERTE NIVEAU 5  ⚠', TW / 2, TH * .25, 64, C.red, 'center');
  txt('SUJET W-01 — VICTOR WEMBANYAMA — SAN ANTONIO', TW / 2, TH * .25 + 70, 34, C.red, 'center');
  const w = D.cohort[wIdx];
  const lines = [
    `probabilité humaine médiane ............ ${pct(w.p)}`,
    `matchs hors norme (< 1 / 100) .......... ${D.stats.rare100} sur ${D.stats.n}`,
    `matchs hors norme (< 1 / 1 000) ........ ${D.stats.rare1000}`,
    `contres réels / attendus pour un humain  × ${fr(D.stats.blk_exp_ratio, 2)}`,
  ];
  lines.forEach((l, i) => { if (t > .6 + i * .45) txt(l, TW / 2, TH * .25 + 160 + i * 44, 30, C.amber, 'center'); });
  if (t > 3) {
    txt('ouverture d\'un dossier permanent. surveillance continue autorisée.', TW / 2, TH * .78, 28, C.red, 'center');
    if (fl) txt('[ ENTRÉE ] OUVRIR LE DOSSIER W-01', TW / 2, TH * .78 + 54, 32, C.g, 'center');
    clickables.push({ x: 0, y: 0, w: TW, h: TH, onClick: () => go('dossier') });
  }
}

// ---------- dossier ----------
const TABS = ['JOURNAL', 'CARTE DES HUMAINS', 'SISMOGRAPHE', 'TRACKER', 'CARTES'];
function drawHeader() {
  const last = D.games[D.games.length - 1];
  txt('DOSSIER W-01 // SURVEILLANCE CONTINUE', 50, 52, 30, C.g);
  txt(`JOUR ${dayNo(last.d) + 1} — dernière observation ${ddmmyy(last.d)}`, TW - 50, 52, 24, C.mid, 'right');
  ctx.fillStyle = C.dim; ctx.fillRect(50, 66, TW - 100, 2);
  const bw = (TW - 100 - 4 * 12) / 5;
  TABS.forEach((n, i) => button(`${i + 1} ${n}`, 50 + i * (bw + 12), 80, bw, 36, () => setTab(i + 1), tab === i + 1));
}
function setTab(n) {
  if (n === 5) { go('extract'); return; }
  tab = n; stateT = 0; if (n === 1) { jAuto = true; jScroll = 0; }
}

function drawJournal(t) {
  const top = 140, bottom = TH - 40, x = 60, w = TW - 120;
  const blocks = D.games.map((g, i) => ({ g, n: notes[i], lines: wrap('« ' + notes[i].s + ' »', w - 40, 24) }));
  const hOf = b => 34 + 30 + b.lines.length * 26 + 18;
  const total = blocks.reduce((a, b) => a + hOf(b), 0);
  const maxScroll = Math.max(0, total - (bottom - top));
  if (jAuto) jTarget = Math.min(maxScroll, t * 140);
  jTarget = Math.max(0, Math.min(maxScroll, jTarget));
  jScroll += (jTarget - jScroll) * .12;
  ctx.save(); ctx.beginPath(); ctx.rect(0, top - 10, TW, bottom - top + 10); ctx.clip();
  let y = top + 20 - jScroll;
  blocks.forEach((b, i) => {
    const h = hOf(b);
    if (y + h > top - 40 && y < bottom + 40) {
      const g = b.g, col = levelCol(b.n.k);
      const s = g.s !== D.games[i - 1]?.s ? `  —  SAISON ${g.s}` : '';
      txt(`JOUR ${String(dayNo(g.d)).padStart(3, '0')}  ·  ${ddmmyy(g.d)}  ·  ${g.home ? 'vs' : '@'} ${g.opp}${s}`, x, y, 26, i === sel ? C.g : C.mid);
      const cc = D.cards[i]; txt(`${g.pts} PTS  ${g.reb} REB  ${g.blk} CTR   ${cc.wl === 'W' ? 'V' : 'D'} ${cc.sas}-${cc.op}`, x + w, y, 24, C.mid, 'right');
      txt(`CLASSE ${TIERS[cc.tier].n}`, x + w, y + 30, 22, cc.tier >= 4 ? C.red : C.dim, 'right');
      txt(`P(HUMAIN) = ${pct(g.p)}`, x, y + 30, 24, col);
      const bx = x + 330, bw2 = 260; ctx.fillStyle = C.faint; ctx.fillRect(bx, y + 17, bw2, 10);
      ctx.fillStyle = col; ctx.fillRect(bx, y + 17, bw2 * Math.min(1, g.r / 6.3), 10);
      if (b.n.k === 'hors') txt('HORS CARTE', bx + bw2 + 20, y + 30, 24, C.red);
      b.lines.forEach((l, k) => txt(l, x + 20, y + 58 + k * 26, 24, b.n.k === 'hors' ? C.red : b.n.k === 'improbable' ? C.g : C.mid));
      ctx.fillStyle = C.faint; ctx.fillRect(x, y + h - 14, w, 1);
    }
    y += h;
  });
  ctx.restore();
  txt('↑ ↓ / molette : parcourir le journal', TW - 60, TH - 14, 18, C.dim, 'right');
}

function plotFrame(x0, y0, w, h, lo, hi) {
  const X = v => x0 + (v - lo) / (hi - lo) * w, Y = v => y0 + h - (v - lo) / (hi - lo) * h;
  ctx.strokeStyle = C.faint; ctx.lineWidth = 1;
  for (let v = Math.ceil(lo); v <= hi; v++) { ctx.beginPath(); ctx.moveTo(X(v), y0); ctx.lineTo(X(v), y0 + h); ctx.moveTo(x0, Y(v)); ctx.lineTo(x0 + w, Y(v)); ctx.stroke(); }
  ctx.strokeStyle = C.dim; ctx.strokeRect(x0, y0, w, h);
  return [X, Y];
}
function infoBox(g, x, y) {
  const n = notes[D.games.indexOf(g)];
  txt(`${ddmmyy(g.d)}  ${g.home ? 'vs' : '@'} ${g.opp}`, x, y, 30, C.g);
  txt(`${g.pts} PTS · ${g.reb} REB · ${g.blk} CTR`, x, y + 36, 26, C.mid);
  txt(`attaque ${g.att >= 0 ? '+' : ''}${fr(g.att, 2)}   défense ${g.dfn >= 0 ? '+' : ''}${fr(g.dfn, 2)}`, x, y + 70, 24, C.mid);
  txt(`P(HUMAIN) ${pct(g.p)}`, x, y + 108, 30, levelCol(n.k));
  txt(oneIn(g.p), x, y + 142, 26, levelCol(n.k));
  wrap('« ' + n.s + ' »', TW - x - 60, 22).forEach((l, k) => txt(l, x, y + 190 + k * 26, 22, C.mid));
  txt('← → changer de match', x, TH - 30, 20, C.dim);
}
function drawMap(t) {
  const x0 = 80, y0 = 150, h = TH - 220, w = Math.min(h * 1.1, TW - 560);
  const [X, Y] = plotFrame(x0, y0, w, h, -2.5, 4.5);
  txt('ATTAQUE →', x0 + w, y0 + h + 30, 22, C.mid, 'right');
  ctx.save(); ctx.translate(x0 - 20, y0); ctx.rotate(-Math.PI / 2); txt('← DÉFENSE', 0, 0, 22, C.mid, 'right'); ctx.restore();
  const nh = Math.min(D.human.length, Math.floor(t * 900));
  ctx.fillStyle = C.dim;
  for (let i = 0; i < nh; i++) { const [a, d] = D.human[i]; ctx.fillRect(X(a) - 1.5, Y(d) - 1.5, 3, 3); }
  txt(`ZONE HUMAINE — ${fr(D.human.length)} matchs de 30 géants`, x0 + 12, y0 + 28, 22, C.dim);
  if (t > 1.2) D.games.forEach((g, i) => {
    const pulse = .6 + .4 * Math.sin(t * 3 + i);
    const r = 3 + g.r * 1.6 * (i === sel ? 1.4 : 1);
    ctx.fillStyle = g.r >= 4.5 ? C.red : C.g2; ctx.globalAlpha = .35 + .65 * pulse * Math.min(1, g.r / 3 + .2);
    ctx.beginPath(); ctx.arc(X(g.att), Y(g.dfn), r, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  });
  const g = D.games[sel];
  ctx.strokeStyle = C.g; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(g.att), Y(g.dfn), 18 + 4 * Math.sin(t * 6), 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(X(g.att), y0); ctx.lineTo(X(g.att), y0 + h); ctx.moveTo(x0, Y(g.dfn)); ctx.lineTo(x0 + w, Y(g.dfn)); ctx.strokeStyle = 'rgba(141,255,180,.25)'; ctx.lineWidth = 1; ctx.stroke();
  infoBox(g, x0 + w + 50, y0 + 30);
}
function drawSismo(t) {
  const x0 = 70, y0 = 160, w = TW - 140, h = TH - 470;
  const n = D.games.length, bw = w / n, Y = r => y0 + h - r / 7 * h;
  [[2, '1 / 100'], [3, '1 / 1 000'], [6, '1 / 1 000 000']].forEach(([r, l]) => {
    ctx.strokeStyle = r === 6 ? C.red : C.dim; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(x0, Y(r)); ctx.lineTo(x0 + w, Y(r)); ctx.stroke(); ctx.setLineDash([]);
    txt(l, x0 + w, Y(r) - 6, 20, r === 6 ? C.red : C.dim, 'right');
  });
  const head = Math.min(n, t * 22);
  D.games.forEach((g, i) => {
    if (i > head) return;
    const x = x0 + i * bw + bw / 2, jit = i > head - 1.5 ? Math.random() * 6 : 0;
    ctx.strokeStyle = i === sel ? C.g : g.r >= 4.5 ? C.red : C.g2; ctx.lineWidth = Math.max(2, bw * .45);
    ctx.beginPath(); ctx.moveTo(x, y0 + h); ctx.lineTo(x, Y(g.r) - jit); ctx.stroke();
    if (i > 0 && g.s !== D.games[i - 1].s) { ctx.strokeStyle = C.mid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - bw / 2, y0 - 10); ctx.lineTo(x - bw / 2, y0 + h); ctx.stroke(); txt(`SAISON ${g.s} →`, x, y0 - 16, 22, C.mid); }
  });
  txt('SAISON 2025-26', x0, y0 - 16, 22, C.mid);
  txt('chaque barre = 1 match · hauteur = improbabilité pour un géant humain', x0, y0 + h + 34, 22, C.dim);
  const sx = x0 + sel * bw + bw / 2;
  ctx.fillStyle = C.g; ctx.beginPath(); ctx.moveTo(sx, y0 + h + 6); ctx.lineTo(sx - 8, y0 + h + 18); ctx.lineTo(sx + 8, y0 + h + 18); ctx.fill();
  infoBoxWide(D.games[sel], x0, y0 + h + 80);
}
function infoBoxWide(g, x, y) {
  const n = notes[D.games.indexOf(g)];
  txt(`${ddmmyy(g.d)}  ${g.home ? 'vs' : '@'} ${g.opp}   —   ${g.pts} PTS · ${g.reb} REB · ${g.blk} CTR`, x, y, 30, C.g);
  txt(`P(HUMAIN) ${pct(g.p)}   (${oneIn(g.p)})`, x, y + 40, 28, levelCol(n.k));
  wrap('« ' + n.s + ' »', TW - 2 * x, 24).forEach((l, k) => txt(l, x, y + 80 + k * 28, 24, C.mid));
  txt('← → changer de match', TW - x, TH - 24, 20, C.dim, 'right');
}

function drawCourt(X, Y, col) {
  ctx.strokeStyle = col; ctx.lineWidth = 1.5;
  const L = (a, b, c, d) => { ctx.beginPath(); ctx.moveTo(X(a), Y(b)); ctx.lineTo(X(c), Y(d)); ctx.stroke(); };
  const R = (a, b, c, d) => { L(a, b, c, b); L(c, b, c, d); L(c, d, a, d); L(a, d, a, b); };
  const A = (cx, cy, r, a0, a1) => { ctx.beginPath(); for (let k = 0; k <= 60; k++) { const a = a0 + (a1 - a0) * k / 60; const px = X(cx + r * Math.cos(a)), py = Y(cy + r * Math.sin(a)); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); };
  R(-250, -47.5, 250, 422.5); R(-80, -47.5, 80, 142.5); R(-60, -47.5, 60, 142.5);
  A(0, 142.5, 60, 0, Math.PI); A(0, 0, 7.5, 0, 7); A(0, 0, 40, 0, Math.PI); L(-30, -7.5, 30, -7.5);
  L(-220, -47.5, -220, 92.5); L(220, -47.5, 220, 92.5); A(0, 0, 237.5, .385, Math.PI - .385);
}
function drawTracker(t) {
  const sc = Math.min((TH - 210) / 470, (TW - 560) / 500), h = 470 * sc, w = 500 * sc, x0 = 70, y0 = 150;
  const X = v => x0 + (v + 250) * sc, Y = v => y0 + (422.5 - v) * sc;
  drawCourt(X, Y, C.dim);
  // radar : balayage depuis le cercle
  const ang = (t * 1.3) % (Math.PI * 2), cx = X(0), cy = Y(0);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  for (let r = 60; r < 480; r += 60) { ctx.strokeStyle = C.faint; ctx.beginPath(); ctx.arc(cx, cy, r * sc, 0, 7); ctx.stroke(); }
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 480 * sc);
  grad.addColorStop(0, 'rgba(61,255,128,.18)'); grad.addColorStop(1, 'rgba(61,255,128,0)');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 480 * sc, -ang - .35, -ang); ctx.fill();
  ctx.strokeStyle = C.g2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(-ang) * 480 * sc, cy + Math.sin(-ang) * 480 * sc); ctx.stroke();
  const glow = (px, py) => { let a = Math.atan2(-(py - cy), px - cx); if (a < 0) a += Math.PI * 2; const d = (ang - a + Math.PI * 4) % (Math.PI * 2); return Math.exp(-d * 1.6); };
  if (trackMode === 'D') {
    const q = .06;
    D.blocks.forEach(([bx, by, pb]) => {
      const px = X(bx), py = Y(by), imp = Math.max(0, 1 - pb / q), gl = glow(px, py);
      ctx.fillStyle = imp > .9 ? C.red : C.g2; ctx.globalAlpha = .25 + .75 * gl;
      ctx.beginPath(); ctx.arc(px, py, 2.5 + imp * imp * 9, 0, 7); ctx.fill();
      if (imp > .9 && gl > .3) { ctx.strokeStyle = C.red; ctx.beginPath(); ctx.arc(px, py, 18, 0, 7); ctx.stroke(); }
    });
  } else {
    D.shots.forEach(([sx, sy, m, a]) => {
      const px = X(sx), py = Y(sy), gl = glow(px, py);
      ctx.fillStyle = a > .85 ? C.red : C.g2; ctx.globalAlpha = (.08 + .5 * a * a) + .5 * gl * a;
      ctx.beginPath(); ctx.arc(px, py, 1.5 + a * a * 7, 0, 7); ctx.fill();
    });
  }
  ctx.globalAlpha = 1; ctx.restore();
  const ix = x0 + w + 50, bw = Math.min(220, (TW - ix - 70 - 16) / 2);
  button('D DÉFENSE', ix, 160, bw, 40, () => trackMode = 'D', trackMode === 'D');
  button('O ATTAQUE', ix + bw + 16, 160, bw, 40, () => trackMode = 'O', trackMode === 'O');
  const L = trackMode === 'D' ? [
    [`${D.stats.blk} NEUTRALISATIONS`, C.g, 34], ['saisons 2025-26 et 2026-27', C.mid, 24], ['',],
    ['taille = improbabilité du contre', C.mid, 24], ['pour un géant humain', C.mid, 24], ['',],
    ['ROUGE : contre jugé quasi impossible', C.red, 24], ['par le modèle (souvent à 3 points)', C.red, 24], ['',],
    [`contres réels / attendus : × ${fr(D.stats.blk_exp_ratio, 2)}`, C.g, 26], ['2e de la cohorte : × 1,66', C.dim, 24],
  ] : [
    [`${fr(D.shots.length)} TIRS — saison 2025-26`, C.g, 34], ['',],
    ['taille = degré d\'anomalie', C.mid, 24], ['(tir rare pour un géant, réussi', C.mid, 24], [' malgré une faible probabilité)', C.mid, 24], ['',],
    ['le cercle reste éteint : normal.', C.dim, 24], ['le mi-distance s\'allume :', C.g, 24], ['la zone où les géants ne vont pas.', C.g, 24],
  ];
  L.forEach(([s, c, z], i) => s && txt(s, ix, 260 + i * 32, z, c));
  txt('balayage radar en cours', ix, TH - 40, 20, C.dim);
}

function drawExtract(t) {
  txt('EXTRACTION DES PIÈCES À CONVICTION', TW / 2, TH / 2 - 40, 40, C.g, 'center');
  const N = D.cards.length, n = Math.min(N, Math.floor(t * 50)), f = Math.round(n / N * 27);
  txt('█'.repeat(f) + '░'.repeat(27 - f), TW / 2, TH / 2 + 20, 34, C.g2, 'center');
  txt(`${n} / ${N} observations classées — I à V`, TW / 2, TH / 2 + 70, 24, C.mid, 'center');
  if (t > 1.9) enterCards();
}

// ---------- cartes ----------
const cardScene = new THREE.Scene();
const cardCam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, .1, 100);
cardCam.position.set(0, 0, 11 * Math.max(1, .8 / (innerWidth / innerHeight)));
const cardUI = document.getElementById('cardsUI');
const TIERS = [null,
  { n: 'I', name: 'OBSERVATION', stamp: 'OBSERVÉ', tag: 'comportement compatible avec un humain' },
  { n: 'II', name: 'ANOMALIE', stamp: 'ANOMALIE', tag: 'moins d\'une chance sur 100' },
  { n: 'III', name: 'PHÉNOMÈNE', stamp: 'PHÉNOMÈNE', tag: 'moins d\'une chance sur 1 000' },
  { n: 'IV', name: 'RENCONTRE', stamp: 'RENCONTRE', tag: 'moins d\'une chance sur 100 000' },
  { n: 'V', name: 'HORS CARTE', stamp: 'CONTACT CONFIRMÉ', tag: 'au-delà de ce que le modèle sait mesurer' },
];
const cards = [];          // un groupe par match (matériaux créés à la demande)
let list = [], pos = 0, filter = 0, mouse = new THREE.Vector2(), mode = 'crt', cardsT0 = 0;

const GLSL_NOISE = `
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=.5; } return v; }
  float rbox(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
  const vec3 navy=vec3(.17,.33,.43), deep=vec3(.23,.45,.56), teal=vec3(.35,.60,.70), sky=vec3(.62,.77,.81),
             cream=vec3(.94,.91,.86), peach=vec3(.90,.76,.69), rose=vec3(.85,.68,.64),
             brown=vec3(.53,.37,.28), dark=vec3(.29,.19,.14);
`;
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

// image du match : les actions deviennent des gouttes de lampe à lave (rendue dans une texture par carte)
const lavaFrag = GLSL_NOISE + `
  varying vec2 vUv; uniform vec4 balls[24]; uniform float nb, time, seed, warm, tier, pose, figAsp, hasFig; uniform vec2 tilt;
  uniform sampler2D figT;
  float figA(vec2 fu){ return texture2D(figT, clamp(fu, 0., 1.)).a * step(0., fu.x)*step(fu.x, 1.)*step(0., fu.y)*step(fu.y, 1.); }
  void main(){
    // la carte entière est le terrain : cercle aux 37 % de la hauteur, 1 unité = largeur du terrain
    vec2 iu = vec2(vUv.x, (vUv.y - .3) * 1.75);
    float slow = time*.012;
    // déformation liquide multi-échelle
    vec2 p = iu + (vec2(fbm(iu*1.1+seed+slow), fbm(iu*1.1+seed*2.3-slow)) - .5) * .34;
    p += (vec2(fbm(p*3.5+seed*1.3), fbm(p*3.5-seed)) - .5) * .13;
    p += (vec2(noise(p*12.+seed), noise(p*12.-seed*2.)) - .5) * .035;
    p += .012*vec2(sin(p.y*11.+seed), sin(p.x*9.+seed*1.7));
    vec2 rim = vec2(.5, .125);
    vec2 grav = vec2(tilt.x, -tilt.y) * .06;
    float fo = 0., fd = 0.;
    for(int i=0;i<24;i++){
      if(float(i) >= nb) break;
      vec4 b = balls[i];
      vec2 dir = b.xy - rim; float L = length(dir);
      dir = L > .001 ? dir / L : vec2(0., 1.);
      if(b.w > .5) dir = normalize(mix(dir, vec2(0., 1.), .55));
      float st = 1.25 + 1.5*smoothstep(.04, .55, L) + .4*step(4.5, tier);
      vec2 c = b.xy - dir*.02*st + grav;
      vec2 dd = (p - c)*vec2(1., .8);
      float a = dot(dd, dir), q = dot(dd, vec2(-dir.y, dir.x));
      q += sin(a*18. + float(i)*1.9 + seed) * .006;
      q *= 1. + .2*smoothstep(-.05, .12, a);
      float r = .042 + .042*sqrt(b.z);
      float f = r*r / ((a*a)/(st*st) + q*q + .0004);
      if(b.w < .5) fo += f; else fd += f;
    }
    // bruit sur la matière : bords déchiquetés, filaments
    float n1 = fbm(p*6. + seed*3.), n2 = fbm(p*16. - seed);
    float F0 = fo + fd, ratio = fo/(F0+1e-4);
    float F = F0 * (1. + (n1 - .5)*1.4) + (n2 - .5)*.6*smoothstep(.2, 1.2, F0);
    float lvl = smoothstep(.3, 2.1, F), core = smoothstep(2.6, 11., F);     // dégradé très large : la forme se dissout
    vec3 top = mix(navy, teal, warm), bot = mix(deep, mix(teal, peach, .35), warm);
    vec3 col = mix(bot, top, clamp(vUv.y + (fbm(p*1.5+seed)-.5)*.5, 0., 1.));
    col *= .86 + .28*fbm(p*3.+seed*.7);                                   // nuages dans le fond
    vec3 hot = mix(rose, peach, smoothstep(.6, 2.6, F)); hot = mix(hot, cream, core);
    vec3 cold = mix(teal, sky, smoothstep(.6, 2.6, F)); cold = mix(cold, vec3(.85,.90,.90), core*.8);
    vec3 blob = mix(cold, hot, smoothstep(.3, .7, ratio));
    blob *= .88 + .24*n2;                                                  // texture dans la forme
    col = mix(col, blob, lvl*.95);
    float iso = abs(fract(F*1.25) - .5);
    col = mix(col, col*1.08 + .04, (1.-smoothstep(0.,.05,iso)) * smoothstep(.4,1.,F) * (1.-core) * .18);
    // brûlures brunes sur les bords, comme la pellicule de référence
    float burn = smoothstep(.45, 1., length((vUv - vec2(.5 + .35*(fract(seed*.41)-.5), .5))*vec2(1.5, 1.))) * fbm(vUv*2.5 + seed);
    col = mix(col, mix(brown, dark, .3), burn*.75);
    vec2 lp = vec2(step(.5, fract(seed*.53))*1.1-.05, .55+.45*fract(seed*.29));
    col += vec3(.28,.13,.05)*smoothstep(.8,0.,length(vUv-lp))*(.3+.4*warm);
    col *= mix(1., .86, smoothstep(.4,.9, length((vUv-.5)*vec2(1.,.8))));
    // ---- le joueur : détouré, passé en bichromie dans la palette de la carte, fondu dans la matière ----
    vec3 glowC = pose < .5 ? mix(cream, peach, .4) : pose < 1.5 ? peach : sky;      // tir / dunk / contre
    if(tier > 4.5){                                                                  // classe V : faisceau d'abduction
      float d = abs(vUv.x - .5), wid = .05 + (1. - vUv.y)*.3;
      float beam = smoothstep(wid, wid*.35, d) * smoothstep(.12, .95, vUv.y) * (.85 + .15*fbm(vec2(vUv.x*8., vUv.y*2. - time*.05)));
      col = mix(col, mix(cream, vec3(1.), .5), beam*.55);
      col += glowC * beam * .12;
    }
    if(hasFig > .5){
      float fh = .6, fw = fh*figAsp*(88./63.);
      if(fw > 1.25){ fh *= 1.25/fw; fw = 1.25; }                                       // cliché large (bras ouverts, groupe)
      vec2 o = vec2(.5 - fw*.5, .265);
      vec2 wv = (vec2(fbm(vUv*7.+seed), fbm(vUv*7.-seed)) - .5) * .014;          // ondulation liquide
      vec2 fu = (vUv + wv - o) / vec2(fw, fh);
      vec4 fig = texture2D(figT, clamp(fu, 0., 1.));
      float a = figA(fu);
      // halo : silhouette floutée (deux anneaux d'échantillons)
      float halo = 0.;
      for(int k=0;k<10;k++){
        float an = float(k)*.6283;
        vec2 dir = vec2(cos(an), sin(an));
        halo += figA(fu + dir*vec2(.025/fw, .02/fh)) + figA(fu + dir*vec2(.06/fw, .045/fh));
      }
      halo /= 20.;
      // contour éclairé : là où le corps s'arrête juste au-dessus
      float up = figA(fu + vec2(0., .01/fh)), side = .5*(figA(fu + vec2(.008/fw, 0.)) + figA(fu - vec2(.008/fw, 0.)));
      float rim = clamp(a - min(up, side), 0., 1.);
      // dissolution : pieds qui se fondent, bords rongés par le bruit
      float nE = fbm(fu*vec2(5., 12.) + seed*2.);
      a *= smoothstep(-.02, .3, fu.y + (nE - .5)*.25);
      a = smoothstep(.15, .85, a - (nE - .5)*.4*(1. - a));
      float lum = dot(fig.rgb, vec3(.299, .587, .114));
      vec3 inkC = mix(dark, navy, .7)*1.1, lite = mix(cream, glowC, .45);
      vec3 duo = mix(inkC, lite, smoothstep(.04, .7, lum));
      duo = mix(duo, duo*(.6 + col), .25);                                           // la matière transparaît
      col = mix(col, col + glowC*.55, halo*(1. - a)*.9);
      col = mix(col, duo + rim*lite*1.4, a*.95);
    }
    // étalonnage : plus de peps ; plus la classe est haute, plus les couleurs sont vives
    float viv = clamp((tier - 1.) / 4., 0., 1.); viv *= viv;
    float g = dot(col, vec3(.299, .587, .114));
    col = mix(vec3(g), col, 1.3 + 1.0*viv);
    col = mix(col, col*vec3(1.06, .98, .92), smoothstep(.45, .85, g)*viv);          // hautes lumières plus chaudes
    col = mix(col, col*vec3(.86, .98, 1.1), smoothstep(.5, .15, g)*viv);           // ombres plus bleues
    col = clamp((col - .5)*(1. + .18*viv) + .5, 0., 1.) * .95 + .035;
    gl_FragColor = vec4(col, 1.);
  }`;
const lavaScene = new THREE.Scene(), lavaCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const lavaQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); lavaScene.add(lavaQuad);
const LAVA_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// recto : tirage + papier + texte + reflets (léger)
const frontFrag = GLSL_NOISE + `
  varying vec2 vUv; uniform sampler2D labelT, lavaT; uniform float time, seed, tier, reveal; uniform vec2 tilt;
  void main(){
    vec2 pc = (vUv-.5)*vec2(63./88., 1.);
    float edge = rbox(pc, vec2(63./88.*.5, .5), .035);
    if(edge > 0.) discard;
    vec3 col = texture2D(lavaT, clamp(vUv + tilt*vec2(.01,-.01), 0., 1.)).rgb;
    float dev = smoothstep(0., .35, reveal*1.4 - noise(vUv*5.+seed)*.5 - (1.-vUv.y)*.15);
    col = mix(vec3(.90,.87,.82), col, dev);
    // voiles pour que la donnée reste lisible
    col = mix(col, col*.35 + dark*.35, smoothstep(.4, .02, vUv.y)*.8);
    col = mix(col, col*.55 + dark*.2, smoothstep(.86, 1., vUv.y)*.6);
    vec4 L = texture2D(labelT, vUv); col = mix(col, L.rgb, L.a * dev);
    float band = vUv.x*.8 + vUv.y*.6 - .7 - tilt.x*1.4 + tilt.y*.6;
    vec3 iri = .5 + .5*cos(6.2832*(band*1.4 + vUv.y*.4 + vec3(0.,.33,.67)));
    col += smoothstep(.22,0., abs(band)) * (.04 + .03*tier) * vec3(1.,.96,.9);
    if(tier > 4.5){
      vec3 pearl = mix(iri, vec3(1.), .6);                                   // liseré nacré, très fin
      col += pearl * (1.-smoothstep(0., .004, abs(edge + .006))) * .35;
    }
    gl_FragColor = vec4(col, 1.);
  }`;

const backFrag = GLSL_NOISE + `
  varying vec2 vUv; uniform sampler2D labelT; uniform float time, seed, tier;
  void main(){
    vec2 pc = (vUv-.5)*vec2(63./88., 1.);
    float edge = rbox(pc, vec2(63./88.*.5, .5), .035);
    if(edge > 0.) discard;
    vec2 u = vUv;
    vec2 w = vec2(fbm(u*2.+time*.03), fbm(u*2.+4.-time*.03)) - .5;
    float b = fbm(u*1.5 + w*.6 + seed*.1);
    vec3 col = mix(navy, teal, smoothstep(.2,.8,b));
    col = mix(col, peach*.85, smoothstep(.55,.0, length(u + w*.2 - vec2(.25,.2)))*.5);
    col *= mix(1., .7, smoothstep(.3,.75, length(u-.5)));
    vec4 L = texture2D(labelT, u); col = mix(col, L.rgb, L.a);
    if(tier > 4.5){ vec3 iri = .5+.5*cos(6.2832*(u.x+u.y*.5+time*.05+vec3(0.,.33,.67))); col += mix(iri, vec3(1.), .6)*(1.-smoothstep(0.,.004,abs(edge+.006)))*.35; }
    gl_FragColor = vec4(col, 1.);
  }`;

const MONO = n => `${n} "IBM Plex Mono", monospace`;
const LW = 896, LH = 1251, LS = LW / 1024;   // canevas réduits (83 cartes)
function labelCanvas(c) {
  const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH;
  const x = cv.getContext('2d'); x.scale(LS, LS);
  const W = 1024, H = 1430, M = 64, ink = 'rgba(248,241,231,', rust = '#ffb09a';
  x.shadowColor = 'rgba(28,16,10,.65)'; x.shadowBlur = 16;           // halo sombre : la donnée reste lisible sur l'image claire
  const T = TIERS[c.tier], legend = c.tier === 5;
  // la carte entière = le terrain (même projection que le shader)
  const X = v => (v + 250) / 500 * W, Y = v => H * (1 - .3 - (v + 50) / 700);
  x.strokeStyle = ink + '.18)'; x.lineWidth = 2;
  const L = (a, b, c2, d) => { x.beginPath(); x.moveTo(X(a), Y(b)); x.lineTo(X(c2), Y(d)); x.stroke(); };
  const A = (cx, cy, r, a0, a1) => { x.beginPath(); for (let k = 0; k <= 80; k++) { const a = a0 + (a1 - a0) * k / 80; const px = X(cx + r * Math.cos(a)), py = Y(cy + r * Math.sin(a)); k ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); };
  L(-80, -47.5, -80, 142.5); L(80, -47.5, 80, 142.5); L(-80, 142.5, 80, 142.5); A(0, 142.5, 60, 0, Math.PI);
  A(0, 0, 7.5, 0, 7); L(-220, -47.5, -220, 92.5); L(220, -47.5, 220, 92.5); A(0, 0, 237.5, .385, Math.PI - .385);
  L(-250, -47.5, 250, -47.5);
  // la donnée brute, inscrite sur la forme
  x.fillStyle = ink + '.8)'; c.marks_made.forEach(([a, b]) => { x.beginPath(); x.arc(X(a), Y(b), 5, 0, 7); x.fill(); });
  x.strokeStyle = ink + '.95)'; x.lineWidth = 3; c.marks_blk.forEach(([a, b]) => {
    x.beginPath(); x.arc(X(a), Y(b), 15, 0, 7); x.stroke();
    x.beginPath(); x.moveTo(X(a) - 24, Y(b)); x.lineTo(X(a) - 17, Y(b)); x.moveTo(X(a) + 17, Y(b)); x.lineTo(X(a) + 24, Y(b)); x.stroke(); });
  x.fillStyle = ink + '.9)'; x.font = MONO('600 24px');
  c.marks_blk.slice(0, 4).forEach(([a, b], k) => x.fillText(`CTR.${k + 1}`, X(a) + 26, Y(b) - 14));
  // cadre fin
  x.strokeStyle = ink + '.35)'; x.lineWidth = 1.5; x.strokeRect(36, 36, W - 72, H - 72);
  // en-tête
  x.fillStyle = ink + '1)'; x.font = MONO('600 36px'); x.fillText(`CLASSE ${T.n} · ${T.name}`, M, 106);
  x.textAlign = 'right'; x.font = MONO('400 36px'); x.fillText('●'.repeat(c.tier) + '○'.repeat(5 - c.tier), W - M, 106);
  x.font = MONO('400 27px'); x.fillStyle = ink + '.85)';
  x.fillText(`N° ${String(c.no).padStart(3, '0')}/${D.cards.length}`, W - M, 150); x.textAlign = 'left';
  x.fillText(`MODE ${POSE_FR[c.pose]} · ${c.fgm}/${c.fga} TIRS · ${c.blk} CTR`, M, 150);
  // légende de lecture, en marge
  x.save(); x.translate(W - 58, H * .47); x.rotate(Math.PI / 2); x.textAlign = 'center'; x.font = MONO('400 24px'); x.fillStyle = ink + '.8)';
  x.fillText(`● PANIER   ○ CONTRE   ATT ${c.att >= 0 ? '+' : ''}${fr(c.att, 1)} · DÉF ${c.dfn >= 0 ? '+' : ''}${fr(c.dfn, 1)}`, 0, 0); x.restore();
  // bloc du bas
  const by = H - 410;
  x.fillStyle = ink + '1)'; x.font = MONO('600 88px'); x.fillText(ddmmyy(c.d), M, by);
  x.textAlign = 'right'; x.font = MONO('600 42px'); x.fillText(`${c.home ? 'vs' : '@'} ${c.opp}`, W - M, by - 8);
  if (c.wl) { x.font = MONO('600 32px'); x.fillStyle = c.wl === 'W' ? ink + '1)' : rust;
    x.fillText(`${c.wl === 'W' ? 'VICTOIRE' : 'DÉFAITE'} ${c.sas}–${c.op}`, W - M, by + 62); }
  x.textAlign = 'left'; x.fillStyle = ink + '1)'; x.font = MONO('600 40px'); x.fillText(`${c.pts} PTS  ${c.reb} REB  ${c.blk} CTR`, M, by + 64);
  x.fillStyle = ink + '.45)'; x.fillRect(M, by + 98, W - 2 * M, 2);
  x.fillStyle = ink + '.9)'; x.font = MONO('400 30px'); x.fillText('PROBABILITÉ HUMAINE', M, by + 148);
  x.fillStyle = ink + '1)'; x.font = MONO('600 76px'); x.fillText(pct(c.p), M, by + 228);
  const gx = W - M - 320, gy = by + 138;
  x.fillStyle = ink + '.9)'; x.font = MONO('400 28px'); x.fillText('DÉF', gx, gy + 10); x.textAlign = 'right'; x.fillText('ATT', W - M, gy + 10);
  x.font = MONO('600 30px'); x.fillText(oneIn(c.p), W - M, by + 226); x.textAlign = 'left';
  x.fillStyle = ink + '.35)'; x.fillRect(gx + 66, gy, 184, 4);
  x.fillStyle = ink + '1)'; x.beginPath(); x.arc(gx + 66 + 184 * c.warm, gy + 2, 9, 0, 7); x.fill();
  x.fillStyle = ink + '.8)'; x.font = MONO('400 25px'); x.fillText(T.tag.toUpperCase(), M, H - 70);
  // tampon (classes II à V)
  if (c.tier >= 2) {
    x.save(); x.translate(W - 230, by - 150); x.rotate(-.16);
    x.strokeStyle = x.fillStyle = legend ? ink + '.95)' : 'rgba(255,176,154,.95)'; x.lineWidth = 4; x.font = MONO('600 40px'); x.textAlign = 'center';
    const tw = x.measureText(T.stamp).width + 48;
    x.strokeRect(-tw / 2, -42, tw, 84); if (legend) x.strokeRect(-tw / 2 - 8, -50, tw + 16, 100);
    x.fillText(T.stamp, 0, 14); x.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return t;
}
function backCanvas(c) {
  const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH;
  const x = cv.getContext('2d'); x.scale(LS, LS);
  const W = 1024, H = 1430, L = a => `rgba(246,238,226,${a})`, cx = W / 2, cy = H * .47;
  x.strokeStyle = L(.55); x.lineWidth = 3; x.strokeRect(46, 46, W - 92, H - 92);
  x.strokeStyle = L(.25); x.lineWidth = 1.5; x.strokeRect(62, 62, W - 124, H - 124);
  x.strokeStyle = L(.7); x.lineWidth = 3;
  [170, 120, 70].forEach(r => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); });
  x.lineWidth = 2; x.beginPath(); x.moveTo(cx - 210, cy); x.lineTo(cx + 210, cy); x.moveTo(cx, cy - 210); x.lineTo(cx, cy + 210); x.stroke();
  x.strokeStyle = L(.9); x.lineWidth = 4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 120 * Math.cos(-.9), cy + 120 * Math.sin(-.9)); x.stroke();
  x.fillStyle = L(.95); x.beginPath(); x.arc(cx + 96, cy - 50, 9, 0, 7); x.fill();
  x.textAlign = 'center'; x.font = MONO('600 92px'); x.fillText('DSAT', cx, cy + 290);
  x.font = MONO('400 23px'); x.fillStyle = L(.75);
  x.fillText('DIVISION DE SURVEILLANCE', cx, cy + 334); x.fillText('DES ANOMALIES TERRESTRES', cx, cy + 362);
  x.font = MONO('600 26px'); x.fillStyle = L(.9); x.fillText('PIÈCE À CONVICTION — DOSSIER W-01', cx, 150);
  const pc = PH.cards[c.no];
  if (pc) {                        // pièce jointe : le cliché retenu par l'agent et pourquoi
    const wrap = (txt, y, maxW, lh, maxL) => { let line = '', n = 0; for (const w of txt.split(' ')) { const t = line ? line + ' ' + w : w;
      if (x.measureText(t).width > maxW && line) { x.fillText(line, cx, y + n * lh); line = w; if (++n >= maxL) return y + n * lh; } else line = t; }
      if (line) x.fillText(line, cx, y + n * lh); return y + (n + 1) * lh; };
    x.font = MONO('600 24px'); x.fillStyle = L(.95);
    x.fillText(`PIÈCE JOINTE · CLICHÉ ${pc.ph.toUpperCase().replace(/_/g, ' ')} · CERTITUDE ${pc.cert} %`, cx, 250);
    x.font = MONO('400 22px'); x.fillStyle = L(.72); wrap(PH.lect[pc.ph] || '', 290, W - 200, 30, 3);
    x.font = MONO('600 21px'); x.fillStyle = L(.85); let y = 1092;
    x.fillText('MOTIFS DU RAPPROCHEMENT', cx, y); y += 32; x.font = MONO('400 21px'); x.fillStyle = L(.7);
    pc.why.slice(0, 2).forEach(r => { y = wrap('· ' + r, y, W - 220, 28, 2); });
  }
  x.font = MONO('400 22px'); x.fillStyle = L(.6); x.fillText(`CLASSE ${TIERS[c.tier].n} · CLASSIFIÉ · NE PAS DIFFUSER`, cx, 188);
  const seq = (c.d.replace(/-/g, '') + String(c.pts) + String(c.reb) + String(c.blk) + String(c.fga)).split('').map(Number);
  let bx = cx - 230; x.fillStyle = L(.85);
  for (let k = 0; bx < cx + 230; k++) { const v = seq[k % seq.length], bw = 2 + (v % 4) * 2; if (k % 2 === 0) x.fillRect(bx, H - 182, bw, 40); bx += bw + 3; }
  x.font = MONO('400 22px'); x.fillStyle = L(.7);
  x.fillText(`N° ${String(c.no).padStart(3, '0')} / ${D.cards.length}  ·  ${c.d.replace(/-/g, '')}-W01`, cx, H - 120);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return t;
}
const cardGeo = new THREE.PlaneGeometry(2.52, 3.52);
// photos détourées (alien/img, voir prepare_images.py) : une par pose, sinon l'image par défaut
const POSES = ['tir', 'dunk', 'contre'], POSE_FR = { tir: 'TIR', dunk: 'DUNK', contre: 'CONTRE' };
const figCache = {}, texLoader = new THREE.TextureLoader();
// le cliché choisi par l'IA pour ce match (match_photos.py → img/photos.js), sinon une image par pose
const PH = window.PHOTOS || { cards: {}, img: {}, lect: {} };
function figureFor(c) {
  const I = window.IMAGES || {}, pool = (I[c.pose] && I[c.pose].length ? I[c.pose] : I.defaut) || [];
  const pc = PH.cards[c.no], file = pc ? PH.img[pc.ph] : pool.length ? pool[c.no % pool.length] : null;
  if (!file) return { tex: null, asp: 1, ready: false };
  if (!figCache[file]) {
    const f = figCache[file] = { tex: null, asp: 1, ready: false };
    f.tex = texLoader.load('img/' + file, t => { f.asp = t.image.width / t.image.height; f.ready = true; t.minFilter = THREE.LinearFilter; });
  }
  return figCache[file];
}
function buildCards() {
  D.cards.forEach((c, i) => {
    const g = new THREE.Group(); g.visible = false;
    Object.assign(g.userData, { i, c, face: 0, flip: 1, shownAt: -1 });
    cardScene.add(g); cards.push(g);
  });
}
function ensure(g) {               // crée les matériaux d'une carte quand elle devient visible
  const u = g.userData; if (u.front) return;
  const c = u.c, seed = u.i * 3.7 + 1.3;
  const balls = Array.from({ length: 24 }, (_, k) => new THREE.Vector4(...(c.balls[k] || [0, 0, 0, 0])));
  u.rt = new THREE.WebGLRenderTarget(480, 670);
  const fig = figureFor(c);
  u.lava = new THREE.ShaderMaterial({ uniforms: { balls: { value: balls }, nb: { value: c.balls.length }, time: { value: 0 },
    seed: { value: seed }, warm: { value: c.warm }, tier: { value: c.tier }, tilt: { value: new THREE.Vector2() },
    pose: { value: POSES.indexOf(c.pose) }, figT: { value: fig.tex }, figAsp: { value: fig.asp }, hasFig: { value: fig.ready ? 1 : 0 } }, vertexShader: LAVA_VERT, fragmentShader: lavaFrag });
  u.front = new THREE.Mesh(cardGeo, new THREE.ShaderMaterial({
    uniforms: { labelT: { value: labelCanvas(c) }, lavaT: { value: u.rt.texture }, time: { value: 0 }, seed: { value: seed },
      tier: { value: c.tier }, reveal: { value: 0 }, tilt: { value: new THREE.Vector2() } },
    vertexShader: VERT, fragmentShader: frontFrag }));
  u.back = new THREE.Mesh(cardGeo, new THREE.ShaderMaterial({
    uniforms: { labelT: { value: backCanvas(c) }, time: { value: 0 }, seed: { value: seed }, tier: { value: c.tier } },
    vertexShader: VERT, fragmentShader: backFrag }));
  u.back.rotation.y = Math.PI; u.front.userData.i = u.back.userData.i = u.i;
  g.add(u.front, u.back); u.lavaDirty = true;
}
function renderLava(u, time) {
  const f = figureFor(u.c); if (!u.lava.uniforms.hasFig.value && f.ready) { const U = u.lava.uniforms; U.figT.value = f.tex; U.figAsp.value = f.asp; U.hasFig.value = 1; }
  u.lava.uniforms.time.value = time; lavaQuad.material = u.lava;
  renderer.setRenderTarget(u.rt); renderer.render(lavaScene, lavaCam); renderer.setRenderTarget(null);
}
function release(g) {
  const u = g.userData; if (!u.front) return;
  [u.front, u.back].forEach(m => { m.material.uniforms.labelT.value.dispose(); m.material.dispose(); g.remove(m); });
  u.rt.dispose(); u.lava.dispose(); u.front = u.back = u.rt = u.lava = null;
}
function setFilter(f) {
  filter = f; list = D.cards.map((c, i) => i).filter(i => !f || D.cards[i].tier === f);
  const legends = list.filter(i => D.cards[i].tier === 5);
  pos = f ? list.length - 1 : list.indexOf(legends[legends.length - 1]);
  if (pos < 0) pos = list.length - 1;
  document.querySelectorAll('#filters button').forEach(b => b.classList.toggle('on', +b.dataset.f === f));
  deal();
}
function deal() {                  // tirage : les cartes arrivent face cachée puis se révèlent
  cardsT0 = performance.now();
  cards.forEach(g => { g.visible = false; Object.assign(g.userData, { face: 0, flip: 1, shownAt: -1, manual: false }); g.position.set(0, -8, 0); });
  list.forEach((i, k) => { const u = cards[i].userData, d = Math.abs(k - pos); u.ts = .15 + d * .12; u.tf = 1.3 + d * .18; cards[i].position.x = (k - pos) * 2; });
}
function updateInfo() {
  const c = D.cards[list[pos]];
  const pc = c && PH.cards[c.no], el = document.getElementById('cardInfo');
  el.textContent = c ? `${String(pos + 1).padStart(2, '0')} / ${list.length}  ·  CLASSE ${TIERS[c.tier].n} ${TIERS[c.tier].name}` : '';
  if (pc) { const d = document.createElement('div'); d.className = 'why';
    d.textContent = `CLICHÉ ${pc.ph.toUpperCase().replace(/_/g, ' ')} · CERTITUDE ${pc.cert} %${pc.why[0] ? ' — ' + pc.why[0] : ''}`; el.appendChild(d); }
}
function enterCards() { mode = 'cards'; cardUI.style.display = 'block'; renderer.setClearColor(0x120d0b); setFilter(filter); }
function exitCards() { mode = 'crt'; cardUI.style.display = 'none'; state = 'dossier'; tab = 4; stateT = 0; renderer.setClearColor(0x000000); }
function flipCard(g) { if (g) { g.userData.face = 1 - g.userData.face; g.userData.manual = true; } }
function curCard() { return cards[list[pos]]; }
let frameNo = 0;
function updateCards(time, rdt) {
  frameNo++;
  const e = 1 - Math.exp(-rdt * 5.5), er = 1 - Math.exp(-rdt * 6);
  const tt = (performance.now() - cardsT0) / 1000;
  cards.forEach(g => { if (!list.includes(g.userData.i)) { g.visible = false; release(g); } });
  list.forEach((i, idx) => {
    const g = cards[i], u = g.userData, k = idx - pos;
    if (Math.abs(k) > 5) { g.visible = false; release(g); return; }
    ensure(g); g.visible = Math.abs(k) <= 3;
    if (g.visible && (k === 0 || u.lavaDirty || (frameNo + i) % 30 === 0)) { renderLava(u, time); u.lavaDirty = false; }
    if (!u.manual && tt > u.tf && u.face === 0 && u.shownAt < 0) u.face = 1;
    if (u.face === 1 && u.shownAt < 0) u.shownAt = tt;
    const tx = k * 2.0, tz = -Math.abs(k) * 1.6 + (k === 0 ? 1.2 : 0), ty = tt > u.ts ? Math.sin(time * .8 + i) * .04 : -8;
    g.position.x += (tx - g.position.x) * e; g.position.y += (ty - g.position.y) * e; g.position.z += (tz - g.position.z) * e;
    u.flip += ((u.face ? 0 : 1) - u.flip) * e;
    const tiltX = k === 0 ? -mouse.y * .25 : 0, tiltY = (k === 0 ? mouse.x * .35 : -Math.sign(k) * .55) + u.flip * Math.PI;
    g.rotation.x += (tiltX - g.rotation.x) * er; g.rotation.y += (tiltY - g.rotation.y) * er;
    const fu = u.front.material.uniforms;
    fu.time.value = time; fu.tilt.value.set(g.rotation.y - u.flip * Math.PI, g.rotation.x);
    u.lava.uniforms.tilt.value.copy(fu.tilt.value);
    fu.reveal.value = u.shownAt < 0 ? 0 : Math.min(1, (tt - u.shownAt) / 1.8);
    u.back.material.uniforms.time.value = time;
    g.renderOrder = -Math.abs(k);
  });
  updateInfo();
  renderer.render(cardScene, cardCam);
}
document.querySelectorAll('#filters button').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); setFilter(+b.dataset.f); }));

// ---------- entrées ----------
addEventListener('keydown', e => {
  if (mode === 'cards') {
    if (e.key === 'ArrowRight') pos = Math.min(list.length - 1, pos + (e.shiftKey ? 10 : 1));
    if (e.key === 'ArrowLeft') pos = Math.max(0, pos - (e.shiftKey ? 10 : 1));
    if (/^[0-5]$/.test(e.key)) setFilter(+e.key);
    if (e.key === 'Escape') exitCards();
    if (e.key === ' ' || e.key === 'f' || e.key === 'F') { e.preventDefault(); flipCard(curCard()); }
    if (e.key === 'r' || e.key === 'R') deal();
    return;
  }
  if (e.key === 'Enter') {
    if (state === 'boot') go('scan');
    else if (state === 'scan') scanSpeed = 4;
    else if (state === 'alert' && stateT > 1) go('dossier');
  }
  if (state === 'dossier') {
    if (/^[1-5]$/.test(e.key)) setTab(+e.key);
    if (e.key === 'ArrowRight') sel = Math.min(D.games.length - 1, sel + 1);
    if (e.key === 'ArrowLeft') sel = Math.max(0, sel - 1);
    if (tab === 1 && e.key === 'ArrowDown') { jAuto = false; jTarget += 120; }
    if (tab === 1 && e.key === 'ArrowUp') { jAuto = false; jTarget -= 120; }
    if (tab === 4 && (e.key === 'd' || e.key === 'D')) trackMode = 'D';
    if (tab === 4 && (e.key === 'o' || e.key === 'O')) trackMode = 'O';
  }
});
addEventListener('wheel', e => { if (mode === 'crt' && state === 'dossier' && tab === 1) { jAuto = false; jTarget += e.deltaY; } });
addEventListener('pointermove', e => { mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
const ray = new THREE.Raycaster();
addEventListener('click', e => {
  if (mode === 'cards') {
    ray.setFromCamera(mouse, cardCam); const hit = ray.intersectObjects(cards, true)[0];
    if (hit) { const k = list.indexOf(hit.object.userData.i); if (k === pos) flipCard(curCard()); else if (k >= 0) pos = k; } return;
  }
  const [x, y] = toTerm(e.clientX, e.clientY);
  for (let k = clickables.length - 1; k >= 0; k--) { const b = clickables[k]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.onClick(); break; } }
});
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); sizeTerm(); crtMat.uniforms.res.value.set(TW, TH);
  cardCam.aspect = innerWidth / innerHeight; cardCam.position.z = 11 * Math.max(1, .8 / cardCam.aspect); cardCam.updateProjectionMatrix();
});

// ---------- boucle ----------
let last = performance.now();
function frame(now) {
  const rdt = Math.min(.5, (now - last) / 1000), dt = Math.min(.1, rdt); last = now; stateT += dt;
  const time = now / 1000;
  if (mode === 'crt') {
    clickables = [];
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, TW, TH);
    if (state === 'boot') drawBoot(stateT);
    else if (state === 'scan') drawScan(stateT);
    else if (state === 'alert') drawAlert(stateT);
    else if (state === 'extract') drawExtract(stateT);
    else if (state === 'dossier') {
      drawHeader();
      [null, drawJournal, drawMap, drawSismo, drawTracker][tab](stateT);
    }
    termTex.needsUpdate = true;
    crtMat.uniforms.time.value = time;
    crtMat.uniforms.alert.value = state === 'alert' ? 1 : 0;
    renderer.render(crtScene, crtCam);
  } else {
    updateCards(time, rdt);
  }
  requestAnimationFrame(frame);
}
Promise.all([document.fonts.load('30px VT323'), document.fonts.load('600 30px "IBM Plex Mono"'), document.fonts.load('400 30px "IBM Plex Mono"')])
  .catch(() => {}).finally(() => {
    buildCards();
    // accès direct : #scan, #alerte, #journal, #carte, #sismographe, #tracker, #cartes
    const h = location.hash.slice(1), T = { journal: 1, carte: 2, sismographe: 3, tracker: 4 };
    if (h === 'scan') go('scan'); else if (h === 'alerte') go('alert');
    else if (T[h]) { go('dossier'); tab = T[h]; } else if (h === 'cartes') { state = 'dossier'; enterCards(); }
    requestAnimationFrame(frame);
  });
