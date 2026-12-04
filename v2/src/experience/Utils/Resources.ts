import { LinearFilter, TextureLoader, type Texture } from 'three';
import EventEmitter from './EventEmitter';
import { sources, type SourceName } from './sources';

/** Charge toutes les sources, puis émet `ready`. */
export default class Resources extends EventEmitter<{ ready: void }> {
  readonly items = new Map<SourceName, Texture>();
  private readonly textureLoader = new TextureLoader();

  constructor() {
    super();
    for (const source of sources) {
      this.textureLoader.load(
        source.path,
        (texture) => this.loaded(source.name, texture),
        undefined,
        (error) => console.error(`Impossible de charger ${source.path}`, error),
      );
    }
  }

  get(name: SourceName): Texture {
    const item = this.items.get(name);
    if (!item) throw new Error(`Ressource « ${name} » pas encore chargée`);
    return item;
  }

  private loaded(name: SourceName, texture: Texture): void {
    // les cartes de données se lisent telles quelles : pas de mipmaps, filtrage linéaire
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    this.items.set(name, texture);
    if (this.items.size === sources.length) this.emit('ready');
  }

  destroy(): void {
    this.items.forEach((texture) => texture.dispose());
    this.items.clear();
    this.clearListeners();
  }
}
