import { DATABASE } from "../config/paths.js";
import { VaultDatabase, ormFor } from "./database.js";

const watchers = new Set();
let closing;

export let database;

export function observe(scope, onChange, onClose, select = orm => orm) {
  const connection = database;
  const watcher = { scope, onChange, onClose, select, pending: Boolean(connection) };
  watchers.add(watcher);
  if (watcher.pending) {
    void connection.read(db => {
      if (watcher.pending && connection === database && watchers.has(watcher)) {
        watcher.pending = false;
        onChange(select(ormFor(db)), { kind: "opened", scope: undefined });
      }
    }).catch(error => console.error(scope, error));
  }

  return () => watchers.delete(watcher);
}

// Read and validate every affected model before making any of its values visible.
export function preparePublication(db, scope, kind) {
  const scopes = Array.isArray(scope) ? scope : [scope];
  const orm = ormFor(db), event = { kind, scope };
  const updates = [];

  for (const watcher of watchers) {
    if (scope && watcher.scope && !scopes.includes(watcher.scope)) continue;
    updates.push({ watcher, value: watcher.select(orm) });
  }

  return () => {
    for (const { watcher, value } of updates) {
      if (!watchers.has(watcher)) continue;
      watcher.pending = false;
      try { watcher.onChange(value, event); }
      catch (error) { console.error(watcher.scope, error); }
    }
  };
}

export function disconnectModels() {
  for (const watcher of watchers) {
    try { watcher.onClose?.(); }
    catch (error) { console.error(watcher.scope, error); }
  }
}

export async function connectDatabase(plugin, { initialize, prepare, onClose }) {
  const vault = plugin.app.vault;
  let active = true;
  const connection = new VaultDatabase(vault, DATABASE, (db, scope, kind) => {
    if (!active) return;
    const notify = prepare(db, scope, kind);

    // The plugin can unload while the prepared SQLite image is being saved.
    return () => { if (active) notify(); };
  });

  const stop = () => {
    active = false;
    if (database !== connection) return;
    database = null;
    closing = connection.close();
    onClose();
  };

  plugin.register(stop);
  await closing;
  if (!active) return;
  const opened = await connection.open(initialize);

  if (!active) {
    connection.close();
    return;
  }

  database = connection;
  try {
    prepare(opened, undefined, "opened")();
  } catch (error) {
    stop();
    throw error;
  }

  const refresh = file => {
    if (file.path === DATABASE)
      void connection.refresh().catch(error => console.error(DATABASE, error));
  };

  for (const name of ["modify", "create", "delete"]) plugin.registerEvent(vault.on(name, refresh));
  plugin.registerEvent(vault.on("rename", (file, old) =>
    refresh(old === DATABASE ? { path: old } : file)));
}
