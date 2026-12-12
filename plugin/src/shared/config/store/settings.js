// Open windows share the same settings object across saves and synced database changes.
import { Store } from "#/shared/lib/store.js";
import { Collection } from "../../db/collection.js";
import { readSettings } from "../repository/settings.js";
import { storedSettings } from "../contract.js";
import { Settings } from "../settings.js";

class SettingsStore extends Store {
  constructor() {
    super({ state: new Settings(storedSettings()) });
    Collection.watch({
      scope: "settings",
      onChange: reader => this.apply(readSettings(reader)),
      onClose: () => this.apply(),
    });
  }

  apply = values => { Object.assign(this.state, new Settings(storedSettings(values))); };
}

export const { state: settingsStore, apply: applyConfig } = new SettingsStore();
