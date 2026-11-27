// Open windows share the same settings object across saves and vault changes.
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { CONFIG } from "../paths.js";
import { storedSettings } from "../contract.js";
import { Settings } from "../settings.js";

class SettingsStore extends Store {
  constructor() {
    super({ state: new Settings(storedSettings()) });
    vaultSync.watchFile({ path: CONFIG, onChange: json => this.apply(json ?? undefined) });
  }

  replace = settings => { Object.assign(this.state, settings); };

  apply = json => this.replace(new Settings(storedSettings(json)));
}

export const {
  state: settingsStore, apply: applyConfig, replace: replaceSettings,
} = new SettingsStore();
