// @ts-check
import { defineConfig } from 'astro/config';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
  server: { port: 4321 },
  vite: {
    // les shaders vivent dans de vrais fichiers .glsl / .vert / .frag, avec #include entre eux
    plugins: [glsl()],
    // three.js pèse à lui seul ~700 ko minifié : c'est attendu, pas la peine d'avertir
    build: { chunkSizeWarningLimit: 1000 },
  },
});
