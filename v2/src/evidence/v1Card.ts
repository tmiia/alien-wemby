// @ts-nocheck
/*
 * Les cartes du v1, à l'identique : repris tels quels de v1-poc/alien/main.js (shaders « lave » et recto,
 * étiquette dessinée), pour que les posters de la page evidence soient exactement les cartes.
 * Seuls changements : l'étiquette rend son canevas (pas une texture three.js), le nombre de cartes vient de TOTAL.
 * Ne pas retoucher ici : le design évoluera à part (voir CardRenderer.ts pour l'usage).
 */

let TOTAL = 83;
/** nombre total de cartes (affiché « N° 083/83 ») */
export const setTotal = (n) => { TOTAL = n; };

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

export const TIERS = [null,
  { n: 'I', name: 'OBSERVATION', stamp: 'OBSERVÉ', tag: 'comportement compatible avec un humain' },
  { n: 'II', name: 'ANOMALIE', stamp: 'ANOMALIE', tag: 'moins d\'une chance sur 100' },
  { n: 'III', name: 'PHÉNOMÈNE', stamp: 'PHÉNOMÈNE', tag: 'moins d\'une chance sur 1 000' },
  { n: 'IV', name: 'RENCONTRE', stamp: 'RENCONTRE', tag: 'moins d\'une chance sur 100 000' },
  { n: 'V', name: 'HORS CARTE', stamp: 'CONTACT CONFIRMÉ', tag: 'au-delà de ce que le modèle sait mesurer' },
];

export const GLSL_NOISE = `
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=.5; } return v; }
  float rbox(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
  const vec3 navy=vec3(.17,.33,.43), deep=vec3(.23,.45,.56), teal=vec3(.35,.60,.70), sky=vec3(.62,.77,.81),
             cream=vec3(.94,.91,.86), peach=vec3(.90,.76,.69), rose=vec3(.85,.68,.64),
             brown=vec3(.53,.37,.28), dark=vec3(.29,.19,.14);
`;

/** sommet : un quad plein cadre (la carte occupe tout le canevas) */
export const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// image du match : les actions deviennent des gouttes de lampe à lave (rendue dans une texture par carte)
export const lavaFrag = GLSL_NOISE + `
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

// recto : tirage + papier + texte + reflets (léger)
export const frontFrag = GLSL_NOISE + `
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

const MONO = n => `${n} "IBM Plex Mono", monospace`;
const LW = 896, LH = 1251, LS = LW / 1024;   // canevas réduits (83 cartes)
const POSES = ['tir', 'dunk', 'contre'], POSE_FR = { tir: 'TIR', dunk: 'DUNK', contre: 'CONTRE' };

export function labelCanvas(c) {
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
  x.fillText(`N° ${String(c.no).padStart(3, '0')}/${TOTAL}`, W - M, 150); x.textAlign = 'left';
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
  return cv;
}
