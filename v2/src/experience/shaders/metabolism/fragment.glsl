// LA MATIÈRE — une passe de simulation par image (ping-pong)
// l'image précédente s'efface vers le blanc, la membrane du moment s'y imprime par-dessus

precision highp float;

uniform sampler2D uPrevious;   // image précédente de la simulation
uniform sampler2D uLogo;       // carte des distances du logo (0.5 = bord, > 0.5 = dedans)
uniform vec2 uResolution;      // taille de la simulation en pixels
uniform float uTime;           // temps de la matière (avance au tempo qui respire)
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

uniform float uLogoMix;        // 0 = cellules, 1 = logo
uniform float uLogoSize;
uniform float uPull;           // aspiration de la matière vers le centre

varying vec2 vUv;

#include ../common/noise.glsl

void main() {
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);

  // --- mémoire : flux sans divergence (rotationnel d'un bruit lent) puis effacement vers le blanc
  vec2 q = vUv * aspect * 1.1;
  float e = 0.02;
  float pot = noise3(vec3(q, uTime * 0.06));
  float px = noise3(vec3(q + vec2(e, 0.0), uTime * 0.06));
  float py = noise3(vec3(q + vec2(0.0, e), uTime * 0.06));
  vec2 curl = vec2(py - pot, -(px - pot)) / e;
  float c = texture2D(uPrevious, vUv - curl * uFlow * 0.006 * uDelta * 60.0 / aspect).r;
  c = mix(c, 1.0, 1.0 - exp(-uFade * uDelta * 60.0));

  // --- aspiration : on lit le champ plus loin du centre que le pixel, avec une rotation,
  // donc la matière déjà en mouvement glisse vers le logo en spirale, à un rythme inégal
  vec2 p = (vUv - 0.5) * aspect * uSize;
  float pullRate = uPull * (0.75 + 0.5 * noise3(vec3(p * 0.4 + 2.7, uTime * 0.1)));
  float angle = uPull * 0.9 / (1.0 + length(p) * 0.8);
  p = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * p * (1.0 + 1.25 * pullRate);

  // --- les cellules : ligne de niveau d'un bruit tordu, le temps en 3e dimension
  vec2 warp = vec2(noise3(vec3(p * 0.5, uTime * 0.05)), noise3(vec3(p * 0.5 + 5.2, uTime * 0.05 + 3.1))) - 0.5;
  float field = fbm3(vec3(p + warp * uDeformation * 2.0, uTime * uSpeed));

  // --- présence : la matière n'existe que dans de grandes régions qui vont et viennent
  float presence = smoothstep(1.0 - uPresence, 1.0 - uPresence + 0.18, noise3(vec3(p * 0.35 + 9.1, uTime * 0.04)));

  // --- le logo : vu à travers une déformation lente et permanente (matière vivante) ;
  // énorme au début de la formation, elle se relâche et la forme se pose
  vec2 lq = (vUv - 0.5) * aspect / uLogoSize;
  vec2 drift = vec2(fbm3(vec3(lq * 1.6, uTime * 0.12)), fbm3(vec3(lq * 1.6 + 7.7, uTime * 0.12 + 2.0))) - 0.5;
  float loose = (1.0 - uLogoMix) * (1.0 - uLogoMix);
  vec2 lu = lq / (1.0 + 0.015 * sin(uTime * 0.9)) + 0.5 + drift * (0.035 + 0.5 * loose);
  float logo = (lu.x > 0.0 && lu.x < 1.0 && lu.y > 0.0 && lu.y < 1.0) ? texture2D(uLogo, lu).r : 0.0;
  logo += (noise3(vec3(lq * 4.0, uTime * 0.25)) - 0.5) * 0.035;            // la surface frémit

  // bascule : le champ glisse vers celui du logo, par vagues plutôt que d'un bloc
  float k = clamp(uLogoMix * 1.3 - 0.2 * noise3(vec3(lq * 1.5, uTime * 0.2)), 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  field = mix(field, logo, k);
  presence = mix(presence, 1.0, k);

  // --- dessin : distance signée au contour, en pixels (positive à l'intérieur)
  float sd = (field - 0.5) / max(fwidth(field), 1e-5);
  float px720 = uResolution.y / 720.0;
  float width = uLineWidth * (0.5 + noise3(vec3(p * 1.3, uTime * 0.15))) * px720;
  float line = (1.0 - smoothstep(0.0, width + 2.2 * px720, abs(sd))) * 0.75;   // trait doux, jamais noir pur

  // dégradé : une ombre part du bord et se fond vers l'intérieur, sa longueur varie le long du contour
  float len = max(1.0, uGradientLength * px720 * (0.4 + 1.2 * noise3(vec3(p * 0.9 + 3.3, uTime * 0.1))));
  float shade = sd > 0.0 ? exp(-sd / len) * uGradientDensity : 0.0;

  float ink = max(line, shade) * presence;
  c = min(c, 1.0 - ink);
  gl_FragColor = vec4(c, c, c, 1.0);
}
