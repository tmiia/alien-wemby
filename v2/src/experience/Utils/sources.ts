/** Tout ce que l'expérience doit charger avant de démarrer. */
export const sources = [
  // carte des distances du logo, générée depuis le logo d'origine (voir _esquisses/img/ref_logo.png)
  { name: 'logoSdf', type: 'texture', path: '/textures/logo_sdf.png' },
] as const;

export type SourceName = (typeof sources)[number]['name'];
