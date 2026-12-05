/*
 * Ce qui distingue les posters des cartes du v1, appliqué sur leur code (v1Card.ts, laissé tel quel) :
 * - la palette cosmique : nuit indigo, nébuleuse violette, néon bleu électrique, étoiles (au lieu du bleu-pêche du v1) ;
 * - le poster a des angles droits ;
 * - le poster ouvert est une feuille de papier : souple, grain, fibres, plis du pliage, encre mate.
 */
import { frontFrag, lavaFrag } from './v1Card';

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

const palette = (source: string) => swap(source, /const vec3 navy=[\s\S]*?dark=vec3\([^)]*\);/, COSMIC);

/** la lave du match, en couleurs cosmiques et sur fond d'étoiles */
export const cosmicLava = [
  palette,
  // la tache de lumière d'angle (orange dans le v1) devient une lueur bleu-violet
  (s: string) => swap(s, 'col += vec3(.28,.13,.05)*', 'col += vec3(.10,.12,.38)*'),
  // hautes lumières un peu bleutées (le v1 les réchauffait)
  (s: string) => swap(s, 'col*vec3(1.06, .98, .92)', 'col*vec3(.98, 1., 1.07)'),
  // des étoiles dans le fond, pas dans la matière : fines, de tailles et d'éclats différents, qui scintillent
  (s: string) =>
    swap(
      s,
      'col *= .86 + .28*fbm(p*3.+seed*.7);',
      `col *= .86 + .28*fbm(p*3.+seed*.7);
    vec2 sg = vUv*vec2(150., 210.); vec2 sc = floor(sg);
    float sh = hash(sc + seed*7.13);
    vec2 so = vec2(hash(sc + 1.7), hash(sc + 3.1)) - .5;
    float sd = length(fract(sg) - .5 - so*.6);
    float star = smoothstep(.12 + .1*sh, 0., sd) * step(.93, sh) * (.55 + .45*sin(time*(1.5 + 3.*sh) + sh*40.));
    col += vec3(.80, .86, 1.) * star * (1. - lvl) * 1.2;`,
    ),
].reduce((s, f) => f(s), lavaFrag);

/** le recto en poster : palette cosmique (voiles d'encre), angles droits */
export const posterFrag = swap(palette(frontFrag), 'if(edge > 0.) discard;', '');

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

/** le recto du poster ouvert, imprimé sur papier : grain, fibres, plis, encre mate, sans le vernis de la carte */
export const paperFrag = [
  (s: string) => 'varying float vShade;\n' + s,
  // pas de reflet vernis : un papier mat n'a qu'un léger lustre
  (s: string) =>
    swap(s, 'col += smoothstep(.22,0., abs(band)) * (.04 + .03*tier) * vec3(1.,.96,.9);', 'col += smoothstep(.35,0., abs(band)) * .012;'),
  (s: string) =>
    swap(
      s,
      /gl_FragColor = vec4\(col, 1\.\);\s*}`?$/,
      `// ---- papier ----
    float grain = hash(floor(vUv*vec2(900., 1260.))) - .5;              // grain fin de l'impression
    float fiber = fbm(vUv*vec2(70., 11.) + seed) - .5;                    // fibres, dans le sens de la feuille
    float tooth = fbm(vUv*vec2(240., 330.)) - .5;                         // relief du papier
    col *= 1. + grain*.05 + fiber*.06 + tooth*.05;
    col = mix(col, vec3(.95, .94, .92), .045);                             // encre mate : le noir n'est jamais noir
    float crease = exp(-abs(vUv.x - .5)*420.) + exp(-abs(vUv.y - .5)*420.)*.8;
    col = mix(col, col*.82 + vec3(.03), crease*.45);                       // usure le long des plis
    col *= 1. + vShade*.3;                                                 // la lumière glisse sur les vagues
    col += max(vShade, 0.)*.05;                                            // et accroche les crêtes
    col *= 1. - .08*smoothstep(.42, .5, max(abs(vUv.x - .5), abs(vUv.y - .5)));  // bords un peu plus sombres
    gl_FragColor = vec4(col, 1.);
  }`,
    ),
].reduce((s, f) => f(s), posterFrag);
