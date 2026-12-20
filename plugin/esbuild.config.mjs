// Build src/app/main.ts into main.js, including the tab sheet from src/app/styles/shadow.scss.
// Compile src/app/styles/main.scss to styles.css and copy manifest.json alongside it.
//   npm run build   into dist/
//   npm run dev     into $WINX_VAULT/.obsidian/plugins/daily-grimoire/ (without it: dist/), again on every save
import { compileSchema } from "./scripts/compile-schema.mjs";
import { loadLocale, localeFile } from "./scripts/load-locale.mjs";
import { imageFunctions } from "./scripts/image-url.mjs";
import esbuild from "esbuild";
import Vue from "unplugin-vue/esbuild";
import * as sass from "sass";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here  = dirname(fileURLToPath(import.meta.url));
const watch = process.argv.includes("--watch");
const out   = watch && process.env.WINX_VAULT ? resolve(process.env.WINX_VAULT, ".obsidian/plugins/daily-grimoire") : resolve(here, "dist");
mkdirSync(out, { recursive: true });

// a release build is minified (the vault syncs it to the phone); the dev one stays readable, with a source map
// partials @use "mixins" from anywhere: src/shared/styles is on the load path; no BOM (charset: false): Obsidian
// pastes the CSS in as text, and the BOM would stick to the first selector, which then matches nothing
const styles = () => writeFileSync(resolve(out, "styles.css"), sass.compile(resolve(here, "src/app/styles/main.scss"), {
  functions: imageFunctions,
  style: watch ? "expanded" : "compressed", loadPaths: [resolve(here, "src/shared/styles")], charset: false,
}).css);
const shadowStyles = {
  name: "shadow-styles",
  setup(build) {
    build.onLoad({ filter: /shadow\.scss$/ }, ({ path }) => {
      const result = sass.compile(path, {
        functions: imageFunctions,
        style: watch ? "expanded" : "compressed", loadPaths: [resolve(here, "src/shared/styles")], charset: false,
      });
      return { contents: result.css, loader: "text", watchFiles: result.loadedUrls.map(fileURLToPath) };
    });
  },
};

const yaml = {
  name: "yaml",
  setup(build) {
    build.onLoad({ filter: localeFile }, ({ path }) => ({
      contents: loadLocale(path), loader: "json",
    }));
    build.onLoad({ filter: /\.yaml$/ }, async ({ path }) => ({
      contents: await compileSchema(path, { types: true }), loader: "js", resolveDir: dirname(path),
    }));
  },
};

const extras = {
  name: "ui-extras",   // styles and manifest go with every JS build
  setup(build) {
    build.onEnd(result => {
      if (result.errors.length) return;
      try { styles(); } catch (e) { if (!watch) throw e; console.error(e.message); }   // a build without styles must fail
      copyFileSync(resolve(here, "manifest.json"), resolve(out, "manifest.json"));
      if (watch) console.log(`Daily Grimoire → ${out}`);
    });
  },
};

const ctx = await esbuild.context({
  entryPoints: [resolve(here, "src/app/main.ts")],
  outfile: resolve(out, "main.js"),
  bundle: true,
  format: "cjs",
  platform: "browser",
  loader: { ".wasm": "binary", ".sql": "text" },
  target: "es2022",
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  sourcemap: watch ? "inline" : false,
  minify: !watch,
  logLevel: "warning",
  // Vue: templates compiled at build time (no compiler in main.js), no Options API, no devtools
  define: {
    __VUE_OPTIONS_API__: "false", __VUE_PROD_DEVTOOLS__: "false", __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false",
    __VUE_I18N_LEGACY_API__: "false", __VUE_I18N_FULL_INSTALL__: "false",
    __INTLIFY_PROD_DEVTOOLS__: "false", __INTLIFY_DROP_MESSAGE_COMPILER__: "false",
  },
  // isProduction: no __file (a path on this computer) in a release build
  plugins: [Vue({ isProduction: !watch }), shadowStyles, yaml, extras],
});
if (watch) {
  await ctx.watch();
  // Sass loads styles and their images outside the JavaScript import graph.
  const { watch: watchDir } = await import("node:fs");
  const rebuild = () => ctx.rebuild().catch(e => console.error(e.message));
  watchDir(resolve(here, "assets"), { recursive: true }, rebuild);
  watchDir(resolve(here, "src"), { recursive: true }, (_, file) => {
    if (file?.endsWith(".scss")) void rebuild();
  });
} else {
  await ctx.rebuild();
  await ctx.dispose();
}
