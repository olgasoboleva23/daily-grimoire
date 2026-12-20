// node's module hooks for the tests: `import … from "obsidian"` gets tests/stubs/obsidian.mjs, a .vue file is
// compiled the way the build does it (unplugin-vue: <script setup> with the template inlined)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import { compileScript, parse } from "@vue/compiler-sfc";
import { loadLocale, localeFile } from "../../scripts/load-locale.mjs";
import { imageFunctions } from "../../scripts/image-url.mjs";

export const resolve = (spec, ctx, next) =>
  spec === "obsidian" ? { url: new URL("./obsidian.mjs", import.meta.url).href, shortCircuit: true } : next(spec, ctx);

export async function load(url, ctx, next) {
  if (url.endsWith(".sql")) return {
    format: "module", shortCircuit: true,
    source: `export default ${JSON.stringify(readFileSync(new URL(url), "utf8"))};`,
  };
  if (url.endsWith(".wasm")) return {
    format: "module", shortCircuit: true,
    source: `import { readFileSync } from "node:fs"; export default readFileSync(new URL(import.meta.url));`,
  };
  if (url.endsWith(".yaml")) {
    if (localeFile.test(url)) return {
      format: "module", source: `export default ${loadLocale(fileURLToPath(url))};`, shortCircuit: true,
    };
    const { compileSchema } = await import("../../scripts/compile-schema.mjs");
    return { format: "commonjs", source: await compileSchema(fileURLToPath(url)), shortCircuit: true };
  }
  if (url.endsWith(".scss")) {
    const css = sass.compile(fileURLToPath(url), {
      loadPaths: [fileURLToPath(new URL("../../src/shared/styles", import.meta.url))],
      functions: imageFunctions,
    }).css;
    return { format: "module", source: `export default ${JSON.stringify(css)}`, shortCircuit: true };
  }
  if (!url.endsWith(".vue")) return next(url, ctx);
  const filename = fileURLToPath(url);
  const { descriptor } = parse(readFileSync(filename, "utf8"), { filename });
  const { content } = compileScript(descriptor, { id: filename, inlineTemplate: true });
  return { format: "module", source: content, shortCircuit: true };
}
