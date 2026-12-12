import { Collection } from "#/shared/db/collection.js";
import { TaskTables } from "./taskTables.js";

class TaskDatabase {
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

  read(select) { return Collection.read(rows => select(new TaskTables(rows))); }
  write(change) { return Collection.write("tasks", rows => change(new TaskTables(rows))); }
}

export const taskDatabase = new TaskDatabase();
