/** Un réglage ajustable en direct (#debug) : valeur par défaut, bornes et libellé du panneau. */
export interface Setting {
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
}

/** Réglages de la matière : les valeurs par défaut sont celles validées sur l'esquisse motion 08. */
export const matter = {
  size: { value: 1.6, min: 0.6, max: 8, step: 0.1, label: 'Taille des formes' },
  presence: { value: 0.43, min: 0, max: 1, step: 0.01, label: 'Quantité de matière' },
  speed: { value: 0.11, min: 0, max: 0.8, step: 0.01, label: 'Vitesse de formation' },
  deformation: { value: 0.9, min: 0, max: 3, step: 0.05, label: 'Déformation' },
  flow: { value: 0, min: 0, max: 3, step: 0.05, label: 'Flux (étirement des traînées)' },
  fade: { value: 0.07, min: 0.01, max: 0.4, step: 0.005, label: 'Effacement des traînées' },
  lineWidth: { value: 0.7, min: 0.2, max: 8, step: 0.1, label: 'Épaisseur du trait (px)' },
  blur: { value: 0.045, min: 0, max: 0.08, step: 0.001, label: 'Flou (profondeur de champ)' },
  gradientLength: { value: 60, min: 0, max: 300, step: 5, label: 'Longueur du dégradé (px)' },
  gradientDensity: { value: 0.55, min: 0, max: 1, step: 0.05, label: 'Densité du dégradé' },
  breathing: { value: 0.5, min: 0, max: 1, step: 0.05, label: 'Respiration du tempo' },
} satisfies Record<string, Setting>;

export type MatterKey = keyof typeof matter;

/** Déroulé de la boucle, en secondes. */
export const timeline = {
  loop: 40,
  /** flash négatif */
  negativeAt: 10,
  negativeLength: 0.85,
  /** le logo se forme dès le flash et se pose lentement */
  logoIn: [10, 17] as const,
  /** puis se dissout en cellules */
  logoOut: [28, 34] as const,
  /** la touche N saute un peu avant le flash, pour voir l'aspiration commencer */
  jumpLead: 3,
};

export const logo = {
  /** taille du logo par rapport à la hauteur de l'écran */
  size: 0.62,
};

export const render = {
  /** la matière est simulée à 720 px de haut au plus, puis agrandie : le flou le permet */
  simMaxHeight: 720,
  maxPixelRatio: 1.5,
};
