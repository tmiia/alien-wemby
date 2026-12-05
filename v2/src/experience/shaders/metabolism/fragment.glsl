// LA MATIÈRE — une passe de simulation par image (ping-pong)
// l'image précédente s'efface vers le blanc, la membrane du moment s'y imprime par-dessus

precision highp float;

uniform sampler2D uPrevious;   // image précédente de la simulation
uniform sampler2D uLogo;       // carte des distances du logo (0.5 = bord, > 0.5 = dedans)
uniform vec2 uResolution;      // taille de la simulation en pixels
uniform float uTime;           // temps de la matière (avance au tempo qui respire)
uniform float uCellTime;       // temps des cellules : le même, mais qui ralentit une fois le logo posé
uniform float uDelta;          // durée de ce pas, déjà modulée par le tempo

uniform float uSize;
uniform float uPresence;
uniform float uSpeed;
uniform float uDeformation;
uniform float uFlow;
uniform float uFade;
uniform float uLineWidth;
uniform float uGradientLength;
uniform float uGradientDensity;

uniform float uBirth;          // 0 = page blanche, 1 = la matière a fini de naître
uniform float uLogoMix;        // 0 = cellules, 1 = logo
uniform float uLogoSize;
uniform float uLogoCenter;     // hauteur du centre du logo à l'écran (0 = bas, 1 = haut)
uniform float uAmbient;        // 0 → 1 : des cellules éparses apparaissent de temps en temps autour du logo
uniform float uAmbientRarity;  // plus c'est haut, plus elles sont rares
uniform float uAmbientClock;    // horloge lente des cellules éparses (temps réel × vitesse + décalage)
uniform float uAmbientOpacity; // opacité de ces cellules éparses (plus discrètes que le métabolisme)
uniform float uPull;           // aspiration de la matière vers le centre

varying vec2 vUv;

#include ../common/noise.glsl

void main() {
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);

  // Coût : chaque noise3 lit 8 hasards. On ne calcule que ce qui se verra :
  // les branches sur des uniformes (flux, aspiration, logo) sont gratuites pour le GPU,
  // et là où la matière est absente on saute tout le dessin.

  // --- mémoire : flux sans divergence (rotationnel d'un bruit lent) puis effacement vers le blanc
  vec2 previousUv = vUv;
  if (uFlow > 0.0) {
    vec2 q = vUv * aspect * 1.1;
    float e = 0.02;
    float pot = noise3(vec3(q, uTime * 0.06));
    float px = noise3(vec3(q + vec2(e, 0.0), uTime * 0.06));
    float py = noise3(vec3(q + vec2(0.0, e), uTime * 0.06));
    vec2 curl = vec2(py - pot, -(px - pot)) / e;
    previousUv -= curl * uFlow * 0.006 * uDelta * 60.0 / aspect;
  }
  float c = texture2D(uPrevious, previousUv).r;
  c = mix(c, 1.0, 1.0 - exp(-uFade * uDelta * 60.0));

  // --- aspiration : on lit le champ plus loin du centre que le pixel, avec une rotation,
  // donc la matière déjà en mouvement glisse vers le logo en spirale, à un rythme inégal
  vec2 p = (vUv - 0.5) * aspect * uSize;
  if (uPull > 0.0) {
    float pullRate = uPull * (0.75 + 0.5 * noise3(vec3(p * 0.4 + 2.7, uCellTime * 0.1)));
    float angle = uPull * 0.9 / (1.0 + length(p) * 0.8);
    p = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * p * (1.0 + 1.25 * pullRate);
  }

  // --- le logo : vu à travers une déformation lente et permanente (matière vivante) ;
  // énorme au début de la formation, elle se relâche et la forme se pose
  float logo = 0.0;
  float k = 0.0;                                                            // 0 = cellules, 1 = logo
  float spot = 0.0;                                                         // 1 = une cellule éparse vit ici
  if (uLogoMix > 0.0) {
    vec2 lq = (vUv - vec2(0.5, uLogoCenter)) * aspect / uLogoSize;
    float loose = (1.0 - uLogoMix) * (1.0 - uLogoMix);
    float amount = 0.035 + 0.5 * loose;
    // hors de la zone que la déformation peut atteindre, la carte du logo vaut 0 : rien à calculer
    if (max(abs(lq.x), abs(lq.y)) < 0.51 + 0.5 * amount) {
      vec2 drift = vec2(fbm2(vec3(lq * 1.6, uTime * 0.12)), fbm2(vec3(lq * 1.6 + 7.7, uTime * 0.12 + 2.0))) - 0.5;
      vec2 lu = lq / (1.0 + 0.015 * sin(uTime * 0.9)) + 0.5 + drift * amount;
      logo = (lu.x > 0.0 && lu.x < 1.0 && lu.y > 0.0 && lu.y < 1.0) ? texture2D(uLogo, lu).r : 0.0;
      logo += (noise3(vec3(lq * 4.0, uTime * 0.25)) - 0.5) * 0.035;        // la surface frémit
    }
    // bascule : le champ glisse vers celui du logo, par vagues plutôt que d'un bloc
    k = clamp(uLogoMix * 1.3 - 0.2 * noise3(vec3(lq * 1.5, uTime * 0.2)), 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);

    // une fois le logo posé : de rares taches de matière naissent et s'éteignent autour de lui,
    // n'importe où sauf sur le logo (les sommets d'un bruit lent, qui montent et redescendent)
    if (uAmbient > 0.0) {
      float away = smoothstep(0.5, 0.7, length(lq));
      float bloom = noise3(vec3(vUv * aspect * 2.2 + 4.4, uAmbientClock));   // temps réel : rythme régulier, indépendant du ralenti et de la respiration
      spot = smoothstep(uAmbientRarity, uAmbientRarity + 0.25, bloom) * away * uAmbient;   // large marge : elles montent lentement
      // la forme des cellules est là dès que la tache naît ; c'est leur encre qui monte, lentement, avec elle
      k *= 1.0 - smoothstep(0.0, 0.15, spot);
    }
  }

  // --- présence : la matière n'existe que dans de grandes régions qui vont et viennent
  float presence = 1.0;
  if (k < 1.0) {
    // naissance : le seuil descend d'au-dessus du bruit jusqu'à sa valeur normale,
    // la matière germe d'abord à ses sommets puis s'étend
    float threshold = mix(1.0, 1.0 - uPresence, uBirth);
    float region = smoothstep(threshold, threshold + 0.18, noise3(vec3(p * 0.35 + 9.1, uCellTime * 0.04)));
    presence = mix(max(region * (1.0 - uAmbient), spot), 1.0, k);   // logo posé : seules les taches éparses portent de la matière
  }

  // --- les cellules : ligne de niveau d'un bruit tordu, le temps en 3e dimension
  // (inutile là où il n'y a pas de matière, ou là où le logo a tout remplacé)
  float field = logo;
  if (presence > 0.0 && k < 1.0) {
    vec2 warp = vec2(noise3(vec3(p * 0.5, uCellTime * 0.05)), noise3(vec3(p * 0.5 + 5.2, uCellTime * 0.05 + 3.1))) - 0.5;
    float cells = fbm3(vec3(p + warp * uDeformation * 2.0, uCellTime * uSpeed));
    field = mix(cells, logo, k);
  }

  // la dérivée se prend hors des branches (elle compare les pixels voisins)
  float fieldWidth = max(fwidth(field), 1e-5);

  // --- dessin : distance signée au contour, en pixels (positive à l'intérieur)
  // (rien à dessiner là où le logo a tout remplacé et où il est absent)
  if (presence > 0.0 && !(k >= 1.0 && logo <= 0.0)) {
    float sd = (field - 0.5) / fieldWidth;
    float px720 = uResolution.y / 720.0;
    float width = uLineWidth * (0.5 + noise3(vec3(p * 1.3, uCellTime * 0.15))) * px720;
    float line = (1.0 - smoothstep(0.0, width + 2.2 * px720, abs(sd))) * 0.75;   // trait doux, jamais noir pur

    // dégradé : une ombre part du bord et se fond vers l'intérieur, sa longueur varie le long du contour
    float len = max(1.0, uGradientLength * px720 * (0.4 + 1.2 * noise3(vec3(p * 0.9 + 3.3, uCellTime * 0.1))));
    float shade = sd > 0.0 ? exp(-sd / len) * uGradientDensity : 0.0;

    float ink = max(line, shade) * presence;
    // cellules éparses : plus transparentes, et elles se révèlent en fondu à mesure que la tache grandit
    float ambientInk = uAmbientOpacity * smoothstep(0.05, 1.0, spot);
    ink *= mix(1.0, ambientInk, smoothstep(0.0, 0.05, spot));
    c = min(c, 1.0 - ink);
  }
  gl_FragColor = vec4(c, c, c, 1.0);
}
