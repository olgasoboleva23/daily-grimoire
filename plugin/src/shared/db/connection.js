import { DATABASE } from "../config/paths.js";
import { VaultDatabase } from "./database.js";

let closing;

export let database;

export async function connectDatabase(plugin, { initialize, publish, onClose }) {
  const vault = plugin.app.vault;
  let active = true;
  const connection = new VaultDatabase(vault, DATABASE, (db, scope) => {
    if (active) publish(db, scope);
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
    publish(opened);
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
