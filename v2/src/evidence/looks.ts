/*
 * Les posters : la matière des cartes du v1 (sa « lave », reprise de v1Card.ts, laissé tel quel) dans une affiche.
 * - la lave, en palette cosmique (nuit indigo, nébuleuse violette, néon bleu, étoiles), est le seul élément en couleur :
 *   elle remplit le cadre horizontal du poster, sur un demi-terrain abstrait (le panier, la raquette, les trois points) ;
 * - autour, l'affiche en noir et blanc sur papier gris clair (la mise en page : layout.ts) ;
 * - le poster ouvert est une feuille de papier : souple, grain, fibres, plis du pliage, encre mate.
 */
import { GLSL_NOISE } from './v1Card';
import { FRAME_ASPECT, FRAME_UV, PAPER } from './layout';

/** remplace un morceau du code du v1, et s'arrête net si le v1 a changé (plutôt qu'un poster faux sans rien dire) */
function swap(source: string, from: string | RegExp, to: string): string {
  const next = source.replace(from, to);
  if (next === source) throw new Error(`posters : morceau du v1 introuvable (${String(from).slice(0, 40)}…)`);
  return next;
}

/**
 * La palette, par rôle (les noms sont ceux du v1) :
 * navy / deep : le fond (nuit) ; teal / sky : la matière « froide » (contres) et son éclat néon ;
 * peach / rose : la matière « chaude » (tirs), en nébuleuse violette ; cream : le cœur des formes, blanc bleuté ;
 * brown / dark : les bords brûlés et l'encre, en violet profond.
 */
const COSMIC = `const vec3 navy=vec3(.025,.025,.10), deep=vec3(.055,.045,.19), teal=vec3(.19,.15,.50), sky=vec3(.46,.63,1.),
             cream=vec3(.88,.93,1.), peach=vec3(.60,.40,.88), rose=vec3(.36,.21,.66),
             brown=vec3(.16,.07,.32), dark=vec3(.02,.02,.07);`;

/** la saturation des posters (1 : celle de la matière, sans retouche), de la classe I à la légendaire (classe V) */
const GRADE = { base: 0.95, legendary: 1.3 };

const palette = (source: string) => swap(source, /const vec3 navy=[\s\S]*?dark=vec3\([^)]*\);/, COSMIC);

const f3 = (v: readonly number[]) => v.map((n) => n.toFixed(4)).join(', ');
/** le papier du poster, comme le canevas de la mise en page */
const PAPER_GLSL = `vec3(${f3(PAPER.map((c) => c / 255))})`;

/**
 * Le match sur un demi-terrain, vu d'en haut, le panier en bas au centre : la « lave » du v1 (ses gouttes : les tirs de
 * Wembanyama en attaque, ses contres et les tirs adverses manqués en défense), ici dans le cadre horizontal du poster.
 *
 * Unités du terrain : 1 = sa largeur (50 pieds) dans les deux sens ; le cercle est en (.5, .1) ; le cadre en montre la
 * largeur entière et 1 / FRAME_ASPECT de profondeur (assez pour la ligne à trois points). Les gouttes arrivent du v1
 * dans ces unités (voir courtBalls). Le terrain est tracé dans la matière, déformé par le même courant qu'elle :
 * on le reconnaît sans qu'il soit net.
 */
export const courtLava = /* glsl */ `
  ${palette(GLSL_NOISE)}
  varying vec2 vUv; uniform vec4 balls[24]; uniform float nb, time, seed, warm, tier; uniform vec2 tilt;
  const float A = ${FRAME_ASPECT.toFixed(4)};
  const vec2 rim = vec2(.5, .1);
  float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba*clamp(dot(pa, ba)/dot(ba, ba), 0., 1.)); }
  // distance aux lignes du demi-terrain
  float court(vec2 p){
    float d = abs(length(p - rim) - .015);                                         // le cercle
    d = min(d, seg(p, vec2(.44, .075), vec2(.56, .075)));                           // la planche
    vec2 q = abs(p - vec2(.5, .195)) - vec2(.16, .19);
    d = min(d, abs(length(max(q, 0.)) + min(max(q.x, q.y), 0.)));                  // la raquette
    if(p.y > .385) d = min(d, abs(length(p - vec2(.5, .385)) - .12));             // le demi-cercle des lancers francs
    if(p.y > .1) d = min(d, abs(length(p - rim) - .08));                           // la zone restrictive
    if(p.y < .279) d = min(d, min(abs(p.x - .06), abs(p.x - .94)));                // les trois points : les coins…
    else d = min(d, abs(length(p - rim) - .475));                                  // …et l'arc
    return min(d, abs(p.y - .005));                                                 // la ligne de fond
  }
  void main(){
    vec2 iu = vec2(vUv.x, vUv.y/A);
    float slow = time*.012;
    // déformation liquide multi-échelle (celle du v1)
    vec2 p = iu + (vec2(fbm(iu*1.1+seed+slow), fbm(iu*1.1+seed*2.3-slow)) - .5) * .34;
    p += (vec2(fbm(p*3.5+seed*1.3), fbm(p*3.5-seed)) - .5) * .13;
    p += (vec2(noise(p*12.+seed), noise(p*12.-seed*2.)) - .5) * .035;
    p += .012*vec2(sin(p.y*11.+seed), sin(p.x*9.+seed*1.7));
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
      vec2 dd = p - c;
      float a = dot(dd, dir), q = dot(dd, vec2(-dir.y, dir.x));
      q += sin(a*18. + float(i)*1.9 + seed) * .006;
      q *= 1. + .2*smoothstep(-.05, .12, a);
      float r = .042 + .042*sqrt(b.z);
      float f = r*r / ((a*a)/(st*st) + q*q + .0004);
      if(b.w < .5) fo += f; else fd += f;
    }
    float n1 = fbm(p*6. + seed*3.), n2 = fbm(p*16. - seed);
    float F0 = fo + fd, ratio = fo/(F0+1e-4);
    float F = F0 * (1. + (n1 - .5)*1.4) + (n2 - .5)*.6*smoothstep(.2, 1.2, F0);
    float lvl = smoothstep(.3, 2.1, F), core = smoothstep(2.6, 11., F);
    vec3 top = mix(navy, teal, warm), bot = mix(deep, mix(teal, peach, .35), warm);
    vec3 col = mix(bot, top, clamp(vUv.y + (fbm(p*1.5+seed)-.5)*.5, 0., 1.));
    col *= .86 + .28*fbm(p*3.+seed*.7);
    // des étoiles dans le fond, pas dans la matière
    vec2 sg = vUv*vec2(210., 140.); vec2 sc = floor(sg);
    float sh = hash(sc + seed*7.13);
    vec2 so = vec2(hash(sc + 1.7), hash(sc + 3.1)) - .5;
    float star = smoothstep(.12 + .1*sh, 0., length(fract(sg) - .5 - so*.6)) * step(.93, sh) * (.55 + .45*sin(time*(1.5 + 3.*sh) + sh*40.));
    col += vec3(.80, .86, 1.) * star * (1. - lvl) * 1.2;
    // le terrain, qui ondule avec la matière (moins qu'elle : on le reconnaît)
    float dl = court(iu + (p - iu)*.22);
    float lines = smoothstep(.006, .0015, dl) + .3*smoothstep(.04, 0., dl);
    vec3 lineC = mix(sky, cream, .55);
    col += lineC * lines * .42;
    // la matière : chaude (les tirs), froide (la défense)
    vec3 hot = mix(rose, peach, smoothstep(.6, 2.6, F)); hot = mix(hot, cream, core);
    vec3 cold = mix(teal, sky, smoothstep(.6, 2.6, F)); cold = mix(cold, vec3(.85,.90,.90), core*.8);
    vec3 blob = mix(cold, hot, smoothstep(.3, .7, ratio));
    blob *= .88 + .24*n2;
    col = mix(col, blob, lvl*.95);
    col += lineC * lines * .1 * lvl;                                                  // et se devine à travers elle
    float iso = abs(fract(F*1.25) - .5);
    col = mix(col, col*1.08 + .04, (1.-smoothstep(0.,.05,iso)) * smoothstep(.4,1.,F) * (1.-core) * .18);
    // bords brûlés, lueur d'angle, vignette
    float burn = smoothstep(.45, 1., length((vUv - vec2(.5 + .35*(fract(seed*.41)-.5), .5))*vec2(1., 1.5))) * fbm(vUv*2.5 + seed);
    col = mix(col, mix(brown, dark, .3), burn*.75);
    vec2 lp = vec2(step(.5, fract(seed*.53))*1.1-.05, .55+.45*fract(seed*.29));
    col += vec3(.10,.12,.38)*smoothstep(.8,0.,length(vUv-lp))*(.3+.4*warm);
    col *= mix(1., .86, smoothstep(.4,.9, length((vUv-.5)*vec2(1.,.8))));
    // classe V : un faisceau d'abduction qui tombe sur le panier
    if(tier > 4.5){
      float bd = abs(vUv.x - .5), wid = .03 + (1. - vUv.y)*.12;
      float beam = smoothstep(wid, wid*.35, bd) * smoothstep(.12, .95, vUv.y) * (.85 + .15*fbm(vec2(vUv.x*8., vUv.y*2. - time*.05)));
      col = mix(col, mix(cream, vec3(1.), .5), beam*.5);
      col += sky * beam * .12;
    }
    // étalonnage : la légendaire a la vivacité qu'avait la classe I du v1, les autres sont plus douces
    float viv = clamp((tier - 1.) / 4., 0., 1.); viv *= viv;
    float g = dot(col, vec3(.299, .587, .114));
    col = mix(vec3(g), col, ${GRADE.base.toFixed(2)} + ${(GRADE.legendary - GRADE.base).toFixed(2)}*viv);
    col = clamp(col, 0., 1.) * .95 + .035;
    gl_FragColor = vec4(col, 1.);
  }`;

/** les gouttes du v1 (x = (LOC_X + 250) / 500, y = (LOC_Y + 50) / 400) dans les unités du terrain de courtLava */
export const courtBall = ([x, y, size, kind]: number[]): [number, number, number, number] => [x!, y! * 0.8, size!, kind!];

/**
 * Le recto du poster : le papier, le cadre où la lave se développe, puis la mise en page
 * (layout.ts) par-dessus. Quand on passe d'un poster à l'autre, le cadre repart d'un papier photo blanc
 * et l'image s'y développe ; le texte, imprimé, est là tout de suite.
 */
export const posterFrag = /* glsl */ `
  ${GLSL_NOISE}
  varying vec2 vUv; uniform sampler2D labelT, lavaT; uniform float time, seed, tier, reveal; uniform vec2 tilt;
  const vec4 frame = vec4(${FRAME_UV.map((v) => v.toFixed(4)).join(', ')});   // le cadre (x, y, largeur, hauteur)
  void main(){
    vec3 col = ${PAPER_GLSL};
    vec2 fu = (vUv - frame.xy)/frame.zw;
    if(fu.x >= 0. && fu.x <= 1. && fu.y >= 0. && fu.y <= 1.){
      vec3 img = texture2D(lavaT, clamp(fu + tilt*vec2(.004, -.006), 0., 1.)).rgb;
      float dev = smoothstep(0., .35, reveal*1.4 - noise(fu*5. + seed)*.5 - (1. - fu.y)*.15);
      col = mix(vec3(.975, .975, .97), img, dev);
    }
    vec4 L = texture2D(labelT, vUv);
    col = mix(col, L.rgb, L.a);
    float band = vUv.x*.8 + vUv.y*.6 - .7 - tilt.x*1.4 + tilt.y*.6;
    col += smoothstep(.35, 0., abs(band)) * .012;                       // papier mat : un lustre à peine
    gl_FragColor = vec4(col, 1.);
  }`;

/**
 * La feuille qui se plie, partagée par le poster ouvert et le poster survolé dans le nuage.
 *
 * C'est une vraie flexion : chaque point suit la courbure de la feuille, qui ne s'étire pas (ce qui se plie vers la
 * caméra raccourcit à l'écran). On la tire par un coin du haut (`lead` : -1 le coin gauche, 1 le droit, 0 le milieu
 * du haut) : les plis sont perpendiculaires à la diagonale qui part de ce coin. `angle` est le corps GLSL de
 * `sheetAngle(u)` : l'angle de la feuille, en radians, à la distance u du coin qui mène (0 = ce coin, 1 = le coin
 * opposé), > 0 vers la caméra ; `sheetBend` reconstruit la feuille à partir de son centre, qui reste en place.
 */
export const sheet = (angle: string) => /* glsl */ `
  float sheetAngle(float u){
    ${angle}
  }
  // la direction des plis : du coin qui mène vers le coin opposé (w : largeur de la feuille, en hauteurs)
  vec2 sheetDir(float lead, float w){ return normalize(vec2(-lead*w, -1.)); }
  // un point de la feuille (p : sa place à plat, centrée, en hauteurs de poster) : (x, y, z) une fois pliée, et l'angle
  vec4 sheetBend(vec2 p, float w, float lead, float amount){
    vec2 d = sheetDir(lead, w);
    float e = abs(d.x)*w*.5 + abs(d.y)*.5;                 // la demi-longueur de la feuille le long de d
    float q = dot(p, d), dq = q/12., s = 0., z = 0.;
    for(int i = 0; i < 12; i++){
      float a = sheetAngle((dq*(float(i) + .5) + e)/(2.*e))*amount;
      s += cos(a)*dq;
      z -= sin(a)*dq;
    }
    return vec4(p + (s - q)*d, z, sheetAngle((q + e)/(2.*e))*amount);
  }
  // la lumière sur la feuille pliée : signée, 0 quand la feuille est à plat
  float sheetLight(float angle, vec2 d, vec2 tilt){
    vec3 n = vec3(sin(angle)*d, cos(angle));
    vec3 l = normalize(vec3(-.3 - tilt.x, .55 + tilt.y, 1.));
    return clamp((dot(n, l) - l.z)*2.2, -.45, .45);
  }`;

/** le nombre d'angles que la physique de la feuille (SheetMotion) donne au shader, du coin qui mène au coin opposé */
export const SHEET_POINTS = 9;

/**
 * Le poster ouvert est une feuille de papier : quand il vole vers la caméra, on le tire par un coin du haut (celui
 * qui fait face à sa destination), qui se plie vers nous, et le reste suit en retard, en une vague qui traverse la
 * feuille en diagonale (les angles et le coin viennent de SheetMotion, qui suit la vitesse de la feuille) ;
 * la lumière glisse sur ses plis et suit l'inclinaison.
 */
export const PAPER_VERT = /* glsl */ `
  uniform float time; uniform vec2 tilt;
  uniform float bend[${SHEET_POINTS}];
  uniform float lead;     // le coin qui mène
  uniform float sheetW;   // la largeur de la feuille (sa hauteur vaut 1)
  varying vec2 vUv; varying float vShade;
  ${sheet(`
    float f = clamp(u, 0., 1.)*${(SHEET_POINTS - 1).toFixed(1)};
    int i = int(min(f, ${(SHEET_POINTS - 2).toFixed(1)}));
    return mix(bend[i], bend[i + 1], f - float(i));`)}
  void main(){
    vUv = uv;
    vec4 b = sheetBend(position.xy, sheetW, lead, 1.);
    vShade = sheetLight(b.w, sheetDir(lead, sheetW), tilt);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(b.xyz, 1.);
  }`;

/** le recto du poster ouvert, imprimé sur papier : grain, fibres, plis, encre mate */
export const paperFrag = [
  (s: string) => 'varying float vShade;\n' + s,
  (s: string) =>
    swap(
      s,
      /gl_FragColor = vec4\(col, 1\.\);\s*}`?$/,
      `// ---- papier ----
    float grain = hash(floor(vUv*vec2(900., 1260.))) - .5;              // grain fin de l'impression
    float fiber = fbm(vUv*vec2(70., 11.) + seed) - .5;                    // fibres, dans le sens de la feuille
    float tooth = fbm(vUv*vec2(240., 330.)) - .5;                         // relief du papier
    col *= 1. + grain*.05 + fiber*.06 + tooth*.05;
    col = mix(col, vec3(.95, .95, .94), .045);                             // encre mate : le noir n'est jamais noir
    float crease = exp(-abs(vUv.x - .5)*420.) + exp(-abs(vUv.y - .5)*420.)*.8;
    col = mix(col, col*.82 + vec3(.03), crease*.45);                       // usure le long des plis
    col *= 1. + vShade*.3;                                                 // la lumière glisse sur les vagues
    col += max(vShade, 0.)*.05;                                            // et accroche les crêtes
    col *= 1. - .08*smoothstep(.42, .5, max(abs(vUv.x - .5), abs(vUv.y - .5)));  // bords un peu plus sombres
    gl_FragColor = vec4(col, 1.);
  }`,
    ),
].reduce((s, f) => f(s), posterFrag);
