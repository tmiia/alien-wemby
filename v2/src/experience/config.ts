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
  tint: { value: 0.3, min: 0, max: 1, step: 0.02, label: 'Rappel bleu électrique (posters)' },
} satisfies Record<string, Setting>;

export type MatterKey = keyof typeof matter;

/**
 * le flash négatif, repère de tout le déroulé : la narration, le logo et le texte de la page sont calés dessus.
 * La matière naît d'abord (birth), la narration commence une fois les cellules installées.
 */
const FLASH = 9.5;

/**
 * Déroulé de l'intro, en secondes : naissance des cellules → métabolisme → flash négatif → le logo se forme et reste.
 * La narration (src/narration/script.ts) est calée sur ces mêmes temps.
 */
export const timeline = {
  /**
   * naissance : la page arrive blanche, la matière germe aux sommets d'un bruit lent
   * puis s'étend jusqu'à sa quantité normale (début → fin, en secondes)
   */
  birth: [0.2, 3.6] as const,
  /** flash négatif, sur « who ? » */
  negativeAt: FLASH,
  negativeLength: 0.85,
  /** le logo se forme dès le flash et se pose lentement, puis reste */
  logoIn: [FLASH, FLASH + 7] as const,
  /** l'aspiration vers le centre se relâche une fois le logo posé */
  pullRelease: [FLASH + 8, FLASH + 14] as const,
  /**
   * de rares cellules apparaissent ensuite autour du logo, en fondu lent qui commence
   * pendant que « him. » s'efface (voir src/narration/script.ts)
   */
  ambientIn: [FLASH + 3.5, FLASH + 10] as const,
  /** une fois le logo posé, les cellules vivent à cette fraction de leur vitesse (plus lent = plus discret) */
  ambientPace: 0.3,
  /** la touche N saute un peu avant le flash, pour voir l'aspiration commencer */
  jumpLead: 3,
  /**
   * au retour depuis la page evidence, l'intro est passée : l'accueil reprend à ce moment,
   * où tout est en place (logo posé, tracker et texte affichés, cellules éparses autour)
   */
  returnAt: FLASH + 16,
};

export const logo = {
  /**
   * taille du logo par rapport à la hauteur de l'écran (écran en paysage) ; elle est aussi limitée
   * par la zone réservée au logo dans la page ([data-logo-frame], au-dessus du texte)
   */
  size: 0.55,
  /**
   * en portrait, le logo suit la largeur : il rétrécit dès que largeur / hauteur passe sous 1 / fitWidth,
   * pour garder des marges sur les côtés (ex. téléphone 390 × 844 → environ la moitié de la largeur)
   */
  fitWidth: 1.1,
  /**
   * rareté des cellules qui apparaissent autour du logo une fois posé (0.5 → 0.9) :
   * plus c'est haut, moins il y en a et moins souvent
   */
  ambientRarity: 0.73,
  /** opacité des cellules qui apparaissent autour du logo (1 = comme pendant le métabolisme) */
  ambientOpacity: 0.45,
  /** vitesse à laquelle les cellules éparses naissent et s'éteignent (plus bas = plus lent, plus discret) */
  ambientDrift: 0.03,
  /** décale le moment où les premières cellules naissent (avance dans le bruit lent qui les fait apparaître) */
  ambientPhase: 3.4,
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
  at: FLASH + 1.5,
  /** attente après un redimensionnement avant de remesurer, en ms */
  resizeDelay: 400,
};
