import SQLite from "better-sqlite3";
import { transformSync } from "esbuild";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const schema = new URL("../src/app/schema.sql", import.meta.url);
const output = new URL("../src/shared/db/tables.js", import.meta.url);
const cli = fileURLToPath(new URL("../node_modules/drizzle-kit/bin.cjs", import.meta.url));
const identifier = name => `"${name.replaceAll('"', '""')}"`;

function createColumnTables(path) {
  const db = new SQLite(":memory:");

  try {
    db.exec(readFileSync(schema, "utf8"));
    db.prepare("ATTACH DATABASE ? AS columns_only").run(path);
    const tableColumns = db.prepare(`SELECT name, type, "notnull" AS required, dflt_value, pk
      FROM pragma_table_info(?, 'main') ORDER BY cid`);

    // Drizzle Kit 0.31 emits malformed SQLite CHECKs and references to filtered-out tables.
    // Generate column bindings from a projection. The real constraints live in schema.sql.
    const tables = db.prepare(`SELECT name FROM main.sqlite_schema
      WHERE type = 'table' AND name NOT GLOB 'sqlite_*' ORDER BY name`).all();

    for (const { name: table } of tables) {
      const columns = tableColumns.all(table);

      if (!columns.length) throw new Error(`Missing table in schema.sql: ${table}`);
      const definitions = columns.map(({ name, type, required, dflt_value: value }) =>
        [identifier(name), type, required && "NOT NULL", value !== null && `DEFAULT (${value})`]
          .filter(Boolean).join(" "));
      const key = columns.filter(column => column.pk).sort((a, b) => a.pk - b.pk);

      if (key.length) definitions.push(`PRIMARY KEY (${key.map(column => identifier(column.name))})`);
      db.exec(`CREATE TABLE columns_only.${identifier(table)} (${definitions.join(", ")})`);
    }
  } finally {
    db.close();
  }
}

const temp = mkdtempSync(join(tmpdir(), "winx-db-generate-"));

try {
  const url = join(temp, "schema.sqlite");
  const out = join(temp, "drizzle");
  const config = join(temp, "drizzle.json");

  createColumnTables(url);
  writeFileSync(config, JSON.stringify({
    dialect: "sqlite", dbCredentials: { url }, out,
    introspect: { casing: "preserve" },
  }));
  execFileSync(process.execPath, [cli, "pull", `--config=${config}`]);
  const generated = readFileSync(join(out, "schema.ts"), "utf8");
  const { code } = transformSync(generated, { loader: "ts", format: "esm" });
  const contents = "// Generated from app/schema.sql by npm run db:generate.\n"
    + "/* eslint-disable max-len -- Generated expressions can exceed the line limit. */\n"
    + "/* eslint-disable padding-line-between-statements -- Formatted by esbuild. */\n"
    + code + "/* eslint-enable max-len, padding-line-between-statements -- End generated code. */\n";

  if (!existsSync(output) || readFileSync(output, "utf8") !== contents) {
    writeFileSync(output, contents);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
