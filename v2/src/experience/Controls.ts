import type Timeline from './Timeline';

/** Raccourcis clavier : ESPACE pause · N aller au flash · R recommencer. */
export default class Controls {
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.code === 'Space') {
      event.preventDefault();
      this.timeline.togglePause();
    }
    const key = event.key.toLowerCase();
    if (key === 'n') this.timeline.jumpToFlash();
    if (key === 'r') this.timeline.restart();
  };

  constructor(private readonly timeline: Timeline) {
    window.addEventListener('keydown', this.onKeyDown);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
