// bruit de valeur 3D lissé (quintique) et sa somme en octaves (fbm)
// le temps passe souvent en 3e dimension : les formes naissent, fusionnent et se scindent

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
    f.z
  );
}

float fbm3(vec3 p) {
  float s = 0.5 * noise3(p);
  p = p * 2.02 + vec3(11.3, 7.1, 3.7);
  s += 0.25 * noise3(p);
  p = p * 2.02 + vec3(11.3, 7.1, 3.7);
  s += 0.125 * noise3(p);
  return s / 0.875;
}

// deux octaves seulement : pour les déformations lentes, la 3e octave ne se voit pas et coûte un tiers
float fbm2(vec3 p) {
  float s = 0.5 * noise3(p);
  p = p * 2.02 + vec3(11.3, 7.1, 3.7);
  s += 0.25 * noise3(p);
  return s / 0.75;
}
