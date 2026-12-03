// Build-time only. The plugin receives the checks and reuses Winx's calendar date rule.
import Ajv, { _ } from "ajv";
import standalone from "ajv/dist/standalone/index.js";
import addKeywords from "ajv-keywords";
import { parse } from "yaml";
import { readFile, writeFile } from "node:fs/promises";
import { isDate } from "../src/shared/lib/dates.js";

// Pure file checks can use the original records. Form checks work on a copy,
// including when the field to normalize is declared in a referenced definition.
function normalizes(node, definitions, seen = new Set()) {
  if (!node || typeof node !== "object" || seen.has(node)) return false;
  seen.add(node);
  if (node.transform || Object.hasOwn(node, "default") || node.additionalProperties === false)
    return true;
  if (node.$ref?.startsWith("#/definitions/")
    && normalizes(definitions[node.$ref.slice("#/definitions/".length)], definitions, seen))
    return true;
  return Object.values(node).some(child => normalizes(child, definitions, seen));
}

export async function compileSchema(path, { types = false } = {}) {
  const schema = parse(await readFile(path, "utf8"));
  const ajv = new Ajv({
    removeAdditional: true, useDefaults: true,
    strict: true, $data: true, allowUnionTypes: true, inlineRefs: false,
    verbose: JSON.stringify(schema).includes('"errorMessage":'), formats: { date: isDate },
    code: { source: true, formats: _`{date:require("#/shared/lib/dates.js").isDate}` },
  });
  addKeywords(ajv, "transform");
  // Ajv puts the failing schema beside each error when it carries editor messages.
  ajv.addKeyword({ keyword: "errorMessage", schemaType: ["string", "object"], valid: true });
  const validators = {};
  const metadata = [];
  if (schema.definitions) {
    ajv.addSchema(schema, "contract");
    for (const [name, definition] of Object.entries(schema.definitions)) {
      validators[name] = "contract#/definitions/" + name;
      if (normalizes(definition, schema.definitions)) metadata.push(`exports.${name}.normalizes = true;`);
      if (definition.enum) metadata.push(`exports.${name}.enum = ${JSON.stringify(definition.enum)};`);
    }
  } else {
    ajv.addSchema(schema, "entry");
    ajv.addSchema({ type: "object", additionalProperties: { $ref: "entry" } }, "records");
    if (normalizes(schema, {})) metadata.push("exports.entry.normalizes = exports.records.normalizes = true;");
    Object.assign(validators, { entry: "entry", records: "records" });
  }

  if (types && schema.title && (!schema.definitions || schema.$ref)) {
    const { compile } = await import("json-schema-to-typescript");
    const declaration = await compile(schema, schema.title, {
      bannerComment: "// Generated from " + path.split("/").at(-1) + ".",
    });
    const target = path.replace(/\.yaml$/, ".generated.d.ts");
    const previous = await readFile(target, "utf8").catch(error => {
      if (error.code !== "ENOENT") throw error;
    });
    if (previous !== declaration) await writeFile(target, declaration);
  }
  return [standalone.default(ajv, validators), ...metadata].join("\n");
}
