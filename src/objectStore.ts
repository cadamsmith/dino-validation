export class ObjectStore<T> {
  private readonly _store: Record<string, T> = {};
  private readonly _defaults: Record<string, T>;

  constructor(data: Record<string, T>) {
    this._store = data;
    this._defaults = { ...data };
  }

  /**
   * Whether the entry is still the built-in one (not changed with
   * `set`, `replace` or `dv.localize`).
   */
  isDefault(key: string): boolean {
    return key in this._defaults && this._store[key] === this._defaults[key];
  }

  keys(): string[] {
    return Object.keys(this._store);
  }

  get(key: string): T | undefined {
    return this._store[key];
  }

  set(key: string, value: T): void {
    this._store[key] = value;
  }

  replace(data: Record<string, T>): void {
    Object.entries(data).forEach(([key, value]) => {
      if (key in this._store) {
        this._store[key] = value;
      }
    });
  }
}
