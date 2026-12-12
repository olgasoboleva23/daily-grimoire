// Publish a transaction after its SQLite image has been saved to the vault.
import { drizzle } from "drizzle-orm/sql-js";
import initSqlJs from "sql.js/dist/sql-wasm-browser.js";
import wasmBinary from "sql.js/dist/sql-wasm-browser.wasm";
import { serial } from "../vault/files.js";

const ormByConnection = new WeakMap();

/** @returns {ReturnType<typeof drizzle>} */
export function ormFor(connection) {
  if (!ormByConnection.has(connection)) ormByConnection.set(connection, drizzle(connection));
  return ormByConnection.get(connection);
}

let engine;
const sqlite = () => engine ??= initSqlJs({ wasmBinary });

function sameBytes(a, b) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export class VaultDatabase {
  #db;
  #bytes;
  #queue = serial();

  constructor(vault, path, onChange) {
    this.vault = vault;
    this.path = path;
    this.onChange = onChange;
  }

  async open(initialize) {
    const SQL = await sqlite();
    const file = this.vault.getFileByPath(this.path);

    if (file) this.#bytes = new Uint8Array(await this.vault.readBinary(file));
    this.#db = new SQL.Database(this.#bytes);
    try {
      this.#db.run("PRAGMA foreign_keys = ON");
      if (await initialize(this.#db, !file)) {
        const bytes = this.#db.export();

        if (file) {
          await this.#save(file, bytes);
        } else {
          const folder = this.path.slice(0, this.path.lastIndexOf("/"));

          if (!await this.vault.adapter.exists(folder)) await this.vault.createFolder(folder);
          await this.vault.createBinary(this.path, bytes.buffer);
          this.#bytes = bytes;
        }

        this.#db.run("PRAGMA foreign_keys = ON");
      }

      return this.#db;
    } catch (error) {
      this.close();
      throw error;
    }
  }

  read(select) { return this.#queue(() => select(this.#db)); }

  async #refresh() {
    const file = this.vault.getFileByPath(this.path);

    if (!file) throw new Error("SQLite database is missing");
    const bytes = new Uint8Array(await this.vault.readBinary(file));

    if (!sameBytes(bytes, this.#bytes)) {
      const SQL = await sqlite();
      const replacement = new SQL.Database(bytes);

      try {
        replacement.run("PRAGMA foreign_keys = ON");
        this.onChange(replacement, undefined, "fileReplaced");
      } catch (error) {
        replacement.close();
        throw error;
      }

      this.#db.close();
      this.#db = replacement;
      this.#bytes = bytes;
    }

    return file;
  }

  refresh() { return this.#queue(() => this.#refresh()); }

  async #save(file, bytes) {
    if (!sameBytes(new Uint8Array(await this.vault.readBinary(file)), this.#bytes))
      throw new Error("SQLite database changed during save");
    await this.vault.modifyBinary(file, bytes.buffer);
    this.#bytes = bytes;
  }

  write(change, scope) {
    return this.#queue(async () => {
      const file = await this.#refresh();
      const db = this.#db;
      db.run("BEGIN");
      try {
        const result = await change(db);

        if (!result) {
          db.run("ROLLBACK");
          return result;
        }

        db.run("COMMIT");
        const bytes = db.export();
        db.run("PRAGMA foreign_keys = ON");
        await this.#save(file, bytes);
        this.onChange(db, scope, "saved");
        return result;
      } catch (error) {
        const SQL = await sqlite();
        db.close();
        this.#db = new SQL.Database(this.#bytes);
        this.#db.run("PRAGMA foreign_keys = ON");
        throw error;
      }
    });
  }

  // A write already accepted by the queue still owns its transaction and vault save.
  close() {
    return this.#queue(() => {
      this.#db?.close();
      this.#db = null;
    });
  }
}
