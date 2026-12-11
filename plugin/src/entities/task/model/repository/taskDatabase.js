import { VaultDatabase } from "#/shared/db/database.js";
import { DATA, MASTER, TASK_RECORDS } from "#/shared/config/paths.js";
import { TaskTables } from "./taskTables.js";

export const DATABASE = `${DATA}/daily-grimoire.sqlite`;

class TaskDatabase {
  connection = null;

  async start(plugin, publish) {
    const vault = plugin.app.vault;
    const connection = new VaultDatabase(vault, DATABASE, db => {
      const tables = new TaskTables(db);
      tables.validate();
      publish(tables.allRecords(), tables.items());
    });
    await connection.open(async db => {
      if (await vault.adapter.exists(TASK_RECORDS) || await vault.adapter.exists(MASTER))
        throw new Error("Сначала перенесите задачи в SQLite. Исходные файлы сохранены.");
      TaskTables.create(db);
    });
    this.connection = connection;
    const refresh = file => {
      if (file.path === DATABASE) void connection.refresh().catch(error => console.error(DATABASE, error));
    };
    for (const name of ["modify", "create", "delete"]) plugin.registerEvent(vault.on(name, refresh));
    plugin.registerEvent(vault.on("rename", (file, old) => refresh(old === DATABASE ? { path: old } : file)));
    plugin.register(() => { this.connection = null; connection.close(); });
  }

  undo(tables, checkProject) {
    const restore = tables.undo(checkProject);
    let done = false;
    return async () => {
      if (done) return false;
      const restored = await this.write(tx => done ? false : restore(tx));
      if (restored) done = true;
      return restored;
    };
  }

  read(select) { return this.connection.read(db => select(new TaskTables(db))); }
  write(change) { return this.connection.write(db => change(new TaskTables(db))); }
}

export const taskDatabase = new TaskDatabase();
