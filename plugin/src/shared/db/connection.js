import { DATABASE } from "../config/paths.js";
import { VaultDatabase, ormFor } from "./database.js";

const watchers = new Set();
let closing;

export let database;

export function observe(scope, onChange, onClose, initial = true) {
  const connection = database;
  const watcher = { scope, onChange, onClose, pending: initial && Boolean(connection) };
  watchers.add(watcher);
  if (watcher.pending) {
    void connection.read(db => {
      if (watcher.pending && connection === database && watchers.has(watcher)) {
        watcher.pending = false;
        onChange(ormFor(db), { kind: "opened", scope: undefined });
      }
    }).catch(error => console.error(scope, error));
  }
  return () => watchers.delete(watcher);
}

export function publishDatabase(db, scope, kind) {
  const scopes = Array.isArray(scope) ? scope : [scope];
  const orm = ormFor(db);
  for (const watcher of watchers) {
    if (scope && watcher.scope && !scopes.includes(watcher.scope)) continue;
    watcher.pending = false;
    watcher.onChange(orm, { kind, scope });
  }
}

export function disconnectModels() {
  for (const watcher of watchers) watcher.onClose?.();
}

export async function connectDatabase(plugin, { initialize, publish, onClose }) {
  const vault = plugin.app.vault;
  let active = true;
  const connection = new VaultDatabase(vault, DATABASE, (db, scope, kind) => {
    if (active) publish(db, scope, kind);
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
    publish(opened, undefined, "opened");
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
