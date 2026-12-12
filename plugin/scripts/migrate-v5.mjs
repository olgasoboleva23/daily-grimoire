// The v5 importer validates against the v6 repositories and schema that originally shipped together.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [directory, output] = process.argv.slice(2);
if (!directory || !output) throw new Error("Usage: migrate-v5.mjs <copied Data directory> <new v6 database>");
const repo = fileURLToPath(new URL("../../", import.meta.url));
const revision = "8ed39cec3d31d05632646d9f2ee9770edff8a26f";
const temp = mkdtempSync(join(tmpdir(), "grimoire-v5-"));
try {
  const archive = execFileSync("git", ["archive", revision, "plugin/src", "plugin/scripts",
    "plugin/tests/stubs", "plugin/package.json", "plugin/manifest.json"], { cwd: repo, maxBuffer: 16 * 1024 * 1024 });
  execFileSync("tar", ["-xf", "-", "-C", temp], { input: archive });
  const cwd = join(temp, "plugin");
  symlinkSync(join(repo, "plugin/node_modules"), join(cwd, "node_modules"), "dir");
  execFileSync(process.execPath, ["--experimental-strip-types", "--import", "./tests/stubs/register.mjs",
    "scripts/migrate-v5.mjs", resolve(directory), resolve(output)], { cwd, stdio: "inherit" });
} finally {
  rmSync(temp, { recursive: true, force: true });
}
