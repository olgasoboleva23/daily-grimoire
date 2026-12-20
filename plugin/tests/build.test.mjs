import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = new URL("../dist/", import.meta.url);

test("build makes a plugin the phone can load", () => {
  execFileSync("npm", ["run", "build"], { cwd: new URL("..", import.meta.url), stdio: "pipe" });
  assert.deepEqual(readdirSync(dist).sort(), ["main.js", "manifest.json", "styles.css"]);
  const manifest = JSON.parse(readFileSync(new URL("manifest.json", dist), "utf8"));
  assert.equal(manifest.id, "daily-grimoire");
  assert.equal(manifest.isDesktopOnly, false);
  const main = readFileSync(new URL("main.js", dist), "utf8");
  assert.doesNotMatch(main, /require\(["'](fs|electron|path|child_process)["']\)/);   // Node/Electron only: no phone
  // a release build names no file on the computer it was built on (Vue's __file is for dev tools)
  assert.doesNotMatch(main, /__file|\/Users\//);
  // Obsidian pastes the CSS in as text: a BOM would stick to the first selector and it would match nothing
  const css = readFileSync(new URL("styles.css", dist), "utf8");
  assert.notEqual(css.charCodeAt(0), 0xfeff);

  // Exercise the document, tab and dialog styles. The phone has no assets folder.
  for (const [output, file, type] of [
    [css, "icons/done-mark.svg", "image/svg+xml"],
    [main, "themes/winx-background.avif", "image/avif"],
    [main, "calendar/morning-horizon.png", "image/png"],
    [main, "compass/symbols.webp", "image/webp"],
    [css, "fonts/cinzel.woff2", "font/woff2"],
    [css, "fonts/quicksand.woff2", "font/woff2"],
    [css, "fonts/cinzel-decorative-400.woff2", "font/woff2"],
    [css, "fonts/cinzel-decorative-700.woff2", "font/woff2"],
    [css, "fonts/pirata-one.woff2", "font/woff2"],
  ]) {
    const bytes = readFileSync(new URL("../assets/" + file, import.meta.url), "base64");
    const url = `data:${type};base64,${bytes}`;
    assert.equal(output.split(url).length - 1, 1, file);
  }
});

test("a Sass error fails the build", () => {
  // a copy of the plugin with a broken stylesheet, sharing node_modules
  const tmp = mkdtempSync(join(tmpdir(), "ui-build-"));
  const here = fileURLToPath(new URL("..", import.meta.url));
  for (const f of ["src", "scripts", "assets", "esbuild.config.mjs", "manifest.json", "package.json"])
    cpSync(join(here, f), join(tmp, f), { recursive: true });
  symlinkSync(join(here, "node_modules"), join(tmp, "node_modules"));
  writeFileSync(join(tmp, "src/app/styles/main.scss"), ".a { color: ");
  try {
    assert.throws(() => execFileSync("node", ["esbuild.config.mjs"], { cwd: tmp, stdio: "pipe" }));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
