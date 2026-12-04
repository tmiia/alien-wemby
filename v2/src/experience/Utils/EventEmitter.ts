type Listener<T> = (payload: T) => void;

/**
 * Petit émetteur d'évènements typé : chaque classe déclare ses évènements et leur contenu.
 * ex. `class Time extends EventEmitter<{ tick: void }>`
 */
export default class EventEmitter<Events extends Record<string, unknown>> {
  private listeners: { [K in keyof Events]?: Set<Listener<Events[K]>> } = {};

  on<K extends keyof Events>(name: K, listener: Listener<Events[K]>): () => void {
    (this.listeners[name] ??= new Set()).add(listener);
    return () => this.off(name, listener);
  }

  off<K extends keyof Events>(name: K, listener: Listener<Events[K]>): void {
    this.listeners[name]?.delete(listener);
  }

  protected emit<K extends keyof Events>(name: K, ...payload: Events[K] extends void ? [] : [Events[K]]): void {
    this.listeners[name]?.forEach((listener) => listener(payload[0] as Events[K]));
  }

  protected clearListeners(): void {
    this.listeners = {};
  }
}
