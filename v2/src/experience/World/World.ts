import { PlaneGeometry } from 'three';
import Metabolism from './Metabolism';
import PostProcess from './PostProcess';
import { matter, qualityLevels, type MatterKey } from '../config';
import type Experience from '../Experience';

/** Le monde : la matière et l'objectif, construits une fois les ressources chargées. */
export default class World {
  private readonly geometry = new PlaneGeometry(2, 2);
  private metabolism: Metabolism | null = null;
  private postProcess: PostProcess | null = null;
  /** les shaders sont compilés : la matière peut commencer */
  private compiled = false;
  private markReady!: () => void;
  /** résolue quand la matière est prête (ressources chargées, shaders compilés) */
  readonly whenReady = new Promise<void>((resolve) => (this.markReady = resolve));

  constructor(private readonly experience: Experience) {
    experience.resources.on('ready', () => this.build());
    experience.timeline.on('restart', () => this.metabolism?.clear());
  }

  private build(): void {
    this.metabolism = new Metabolism(this.experience, this.geometry, this.experience.resources.get('logoSdf'));
    this.postProcess = new PostProcess(this.experience, this.geometry);
    // tant que les shaders compilent, la page reste blanche et le temps de l'intro ne compte pas
    Promise.all([this.metabolism.compile(), this.postProcess.compile()])
      .catch((error) => console.warn('Compilation des shaders en direct (repli)', error))
      .finally(() => {
        this.compiled = true;
        this.markReady();
      });
    this.setupDebug();
  }

  private setupDebug(): void {
    const ui = this.experience.debug.ui;
    if (!ui) return;

    const addSettings = (title: string, keys: MatterKey[]) => {
      const folder = ui.addFolder(title);
      for (const key of keys) {
        const s = matter[key];
        folder.add(s, 'value', s.min, s.max, s.step).name(s.label);
      }
    };
    addSettings('Matière', ['size', 'presence', 'speed', 'deformation', 'flow', 'fade', 'breathing']);
    addSettings('Trait', ['lineWidth', 'gradientLength', 'gradientDensity']);
    addSettings('Objectif', ['blur']);

    const { timeline } = this.experience;
    const actions = {
      pause: () => timeline.togglePause(),
      flash: () => timeline.jumpToFlash(),
      restart: () => timeline.restart(),
      bench: () => console.info(this.experience.bench(240)),
    };
    const { quality } = this.experience;
    const levels = Object.fromEntries(qualityLevels.map((level, index) => [level.label, index]));
    // passe par set() pour que le changement soit appliqué (lil-gui écrit directement la propriété)
    const qualityControl = {
      get level() {
        return quality.level;
      },
      set level(value: number) {
        quality.set(Number(value));
      },
    };
    ui.addFolder('Qualité').add(qualityControl, 'level', levels).name('Niveau (baisse seul si lent)').listen();

    const folder = ui.addFolder('Déroulé');
    folder.add(actions, 'pause').name('Pause / lecture (espace)');
    folder.add(actions, 'flash').name('Aller au flash (N)');
    folder.add(actions, 'restart').name('Recommencer (R)');
    folder.add(actions, 'bench').name('Mesurer le coût GPU (console)');
  }

  get ready(): boolean {
    return this.metabolism !== null && this.compiled;
  }

  /** La matière repart d'une page blanche. */
  clear(): void {
    this.metabolism?.clear();
  }

  resize(): void {
    this.metabolism?.resize();
    this.postProcess?.resize();
  }

  update(): void {
    if (!this.ready || !this.metabolism || !this.postProcess) return;
    this.metabolism.update();
    this.postProcess.update(this.metabolism.texture);
  }

  destroy(): void {
    this.metabolism?.destroy();
    this.postProcess?.destroy();
    this.geometry.dispose();
  }
}
