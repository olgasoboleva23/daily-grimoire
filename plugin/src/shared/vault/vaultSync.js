// Share Obsidian events across file subscriptions for the lifetime of the plugin.
import { ref } from "vue";
import { parseJsonObject } from "./files.js";

class VaultSync {
  ready = ref(false);
  #files = new Map();
  #plugin = null;

  // Keep declarations across plugin reloads. Only the running plugin delivers changes.
  watchFile({ path, onChange }) {
    const listeners = this.#files.get(path) ?? new Set();
    const listener = { onChange, revision: 0 };
    listeners.add(listener);
    this.#files.set(path, listeners);
    const vault = this.#plugin?.app.vault;

    if (vault) this.#changed(path, vault.getFileByPath(path), [listener]);
    return () => {
      if (!listeners.delete(listener)) return;
      listener.revision++;
      if (!listeners.size && this.#files.get(path) === listeners) this.#files.delete(path);
    };
  }

  #decode(path, text) {
    if (text === null || !path.endsWith(".json")) return text;
    return parseJsonObject(text);
  }

  async #read(path, file, listeners = this.#files.get(path)) {
    if (!listeners || !this.#plugin) return;
    const plugin = this.#plugin;
    const pending = Array.from(listeners, listener => [listener, ++listener.revision]);
    // A late subscriber can still be constructing its store when the file is missing.
    const text = await (file ? plugin.app.vault.cachedRead(file) : null);

    if (plugin !== this.#plugin || !pending.some(([l, r]) => l.revision === r)) return;
    let value;

    try {
      value = this.#decode(path, text);
    } catch (error) {
      console.error(`Could not load ${path}; keeping the last value`, error);
      return;
    }

    for (const [listener, revision] of pending) {
      if (plugin !== this.#plugin || listener.revision !== revision) continue;
      try {
        listener.onChange(value);
      } catch (error) {
        console.error(`Could not load ${path}; keeping the last value`, error);
      }
    }
  }

  #changed(path, file, listeners) {
    void this.#read(path, file, listeners).catch(error => console.error(path, error));
  }

  start(plugin) {
    const { vault, workspace, metadataCache } = plugin.app;

    const initial = [...this.#files].map(([path, listeners]) => [path, [...listeners]]);
    this.#plugin = plugin;
    plugin.register(() => {
      this.#plugin = null;
      for (const listeners of this.#files.values())
        for (const listener of listeners) listener.revision++;
      this.ready.value = false;
    });

    const changed = file => this.#changed(file.path, file);
    const drop = path => this.#changed(path, null);
    plugin.registerEvent(vault.on("modify", changed));
    plugin.registerEvent(vault.on("create", changed));
    plugin.registerEvent(vault.on("delete", file => drop(file.path)));
    plugin.registerEvent(vault.on("rename", (file, old) => { drop(old); changed(file); }));

    let started = false;
    const load = async () => {
      if (started || plugin !== this.#plugin) return;
      started = true;
      try {
        for (const [path, listeners] of initial) {
          if (plugin !== this.#plugin) return;
          const active = listeners.filter(listener => this.#files.get(path)?.has(listener));

          if (active.length) await this.#read(path, vault.getFileByPath(path), active);
        }
      } catch (error) {
        started = false;
        console.error("Could not finish loading the vault", error);
        return;
      }

      initial.length = 0;
      if (plugin === this.#plugin) this.ready.value = true;
    };

    plugin.registerEvent(metadataCache.on("resolved", load));
    if (workspace.layoutReady) void load();
    else workspace.onLayoutReady(load);
  }
}

export const vaultSync = new VaultSync();
