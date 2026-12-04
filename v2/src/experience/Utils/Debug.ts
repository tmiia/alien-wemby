import GUI from 'lil-gui';

/**
 * Panneau de réglages lil-gui, actif seulement si l'adresse finit par #debug.
 * Le site public reste propre ; en #debug, la touche H masque / affiche le panneau.
 */
export default class Debug {
  readonly active = window.location.hash === '#debug';
  readonly ui: GUI | null = null;

  private visible = true;
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 'h' || !this.ui) return;
    this.visible = !this.visible;
    this.ui.show(this.visible);
  };

  constructor() {
    if (!this.active) return;
    this.ui = new GUI({ title: 'ALIEN — RÉGLAGES', width: 300 });
    window.addEventListener('keydown', this.onKeyDown);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.ui?.destroy();
  }
}
