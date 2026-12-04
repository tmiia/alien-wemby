// quad plein écran : la géométrie fait déjà -1 → 1, pas de caméra à appliquer
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 1.0);
}
