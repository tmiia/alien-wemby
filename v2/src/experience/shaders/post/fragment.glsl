// L'OBJECTIF — profondeur de champ (bande nette en diagonale), contraste adouci, négatif, flash, grain

precision highp float;

uniform sampler2D uSource;     // la simulation
uniform vec2 uResolution;      // taille de l'écran (pour le rapport largeur / hauteur)
uniform float uTime;
uniform float uBlur;
uniform float uInvert;         // 1 = négatif
uniform float uFlash;          // 1 = blanc total
uniform float uTint;           // 0 = noir et blanc, 1 = rappel bleu-violet appuyé

varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  // flou : un peu partout, davantage hors d'une bande nette qui ondule lentement
  float focus = abs((vUv.y - 0.5) - 0.4 * (vUv.x - 0.5) - 0.1 * sin(uTime * 0.17));
  float radius = uBlur * mix(0.3, 1.0, smoothstep(0.05, 0.5, focus));

  float c = texture2D(uSource, vUv).r;
  float sum = c * 0.5;
  float weight = 0.5;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 2.39996;                         // angle d'or : 8 échantillons bien répartis
    float r = sqrt((float(i) + 0.5) / 8.0);
    sum += texture2D(uSource, vUv + vec2(cos(a), sin(a)) * r * radius * vec2(uResolution.y / uResolution.x, 1.0)).r;
    weight += 1.0;
  }
  c = sum / weight;

  c = mix(c, smoothstep(0.0, 1.0, c), 0.5);                // contraste adouci : bords moins sombres
  c = mix(c, 1.0 - c, uInvert);

  // rappel du bleu électrique des posters : dans les dégradés, pas dans le blanc ; la teinte glisse lentement
  // du bleu électrique vers un bleu un peu plus violet. On n'ajoute que la couleur, à luminosité égale.
  float drift = 0.5 + 0.5 * sin(vUv.x * 2.3 - vUv.y * 1.7 + uTime * 0.05);
  vec3 hue = mix(vec3(0.16, 0.36, 1.0), vec3(0.34, 0.28, 1.0), drift);
  vec3 chroma = hue - dot(hue, vec3(0.2126, 0.7152, 0.0722));
  float body = pow(4.0 * c * (1.0 - c), 0.6);   // large : du gris moyen jusqu'aux traits sombres
  vec3 col = vec3(c) + chroma * uTint * body * (1.0 - uInvert);

  col = mix(col, vec3(1.0), uFlash);
  col += (hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 91.0) - 0.5) * 0.015;   // grain
  gl_FragColor = vec4(col, 1.0);
}
