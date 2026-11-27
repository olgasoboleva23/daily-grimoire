// Build-time only. The plugin receives the checks and reuses Winx's calendar date rule.
import Ajv, { _ } from "ajv";
import standalone from "ajv/dist/standalone/index.js";
import { parse } from "yaml";
import { readFile, writeFile } from "node:fs/promises";
import { isDate } from "../src/shared/lib/dates.js";

export async function compileSchema(path, { types = false } = {}) {
  const schema = parse(await readFile(path, "utf8"));
  const ajv = new Ajv({
    strict: true, $data: true, allowUnionTypes: true, inlineRefs: false,
    verbose: JSON.stringify(schema).includes('"errorMessage":'), formats: { date: isDate },
    code: { source: true, formats: _`{date:require("#/shared/lib/dates.js").isDate}` },
  });
  // Ajv puts the failing schema beside each error when it carries editor messages.
  ajv.addKeyword({ keyword: "errorMessage", schemaType: ["string", "object"], valid: true });
  const validators = {};
  const enumerations = [];
  if (schema.definitions) {
    ajv.addSchema(schema, "contract");
    for (const [name, definition] of Object.entries(schema.definitions)) {
      validators[name] = "contract#/definitions/" + name;
      if (definition.enum) enumerations.push(`exports.${name}.enum = ${JSON.stringify(definition.enum)};`);
    }
  } else {
    ajv.addSchema(schema, "entry");
    ajv.addSchema({ type: "object", additionalProperties: { $ref: "entry" } }, "records");
    Object.assign(validators, { entry: "entry", records: "records" });
  }

  if (types && schema.title && !schema.definitions) {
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
  return [standalone.default(ajv, validators), ...enumerations].join("\n");
}
