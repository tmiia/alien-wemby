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
  /** taille du logo par rapport à la hauteur de l'écran (écran en paysage) */
  size: 0.62,
  /**
   * en portrait, le logo suit la largeur : il rétrécit dès que largeur / hauteur passe sous 1 / fitWidth,
   * pour garder des marges sur les côtés (ex. téléphone 390 × 844 → environ la moitié de la largeur)
   */
  fitWidth: 1.1,
};

/**
 * Niveaux de qualité, du plus beau au plus léger. L'expérience démarre au premier
 * et descend d'un cran si la machine ne tient pas la cadence (voir Utils/Quality.ts).
 * - simMaxHeight : la matière est simulée à cette hauteur au plus, puis agrandie (le flou le permet)
 * - maxPixelRatio : densité de pixels maximale de l'écran final
 */
export const qualityLevels = [
  { label: 'Haute', simMaxHeight: 720, maxPixelRatio: 1.5 },
  { label: 'Moyenne', simMaxHeight: 600, maxPixelRatio: 1.25 },
  { label: 'Basse', simMaxHeight: 480, maxPixelRatio: 1 },
] as const;

/** Mesure du GPU au démarrage (et après un redimensionnement) pour choisir le niveau de qualité. */
export const calibration = {
  /** coût maximal d'une image, en ms : 60 images / s laissent 16,6 ms, on garde de la marge pour le navigateur */
  frameBudget: 13,
  /** images mesurées par niveau ; on mesure trois fois et on garde la meilleure (le reste est du bruit) */
  frames: 16,
  /**
   * images de chauffe avant la première mesure : les GPU intégrés (Intel) montent en fréquence
   * progressivement, les premières images sont jusqu'à 1,5× plus lentes qu'en régime normal
   */
  warmup: 16,
  /** moment de la boucle mesuré : la formation du logo, la phase la plus coûteuse */
  at: 11.5,
  /** attente après un redimensionnement avant de remesurer, en ms */
  resizeDelay: 400,
};
