// Serialize a document record in its stored Markdown format.
// written as is; anything else in "quotes"
const PLAIN = /^[\p{L}\p{N}][\p{L}\p{N} _.,!?()&'-]*$/u;
const DATE = /^\d{4}-\d{2}-\d{2}$/, OTHER = /^(true|false|yes|no|on|off|y|n|null)$/i;
const BARE = v => PLAIN.test(v) && (DATE.test(v) || /^\p{L}/u.test(v) && !OTHER.test(v));
const value = v => typeof v === "number" ? String(v) : BARE(v) ? v : JSON.stringify(v);
const prop = (k, v) =>
  v == null || v === "" ? `${k}:`
  : Array.isArray(v) ? (v.length ? `${k}:\n${v.map(x => `  - ${value(x)}`).join("\n")}`
    : `${k}: []`)
  : `${k}: ${value(v)}`;

export function markdown({ props: fields, title, body, sections: parts }) {
  const props = Object.entries(fields).map(([k, v]) => prop(k, v)).join("\n");
  const sections = Object.entries(parts)
    .map(([h, body]) => `## ${h}\n${body ? body + "\n" : ""}`).join("\n");

  const rest = [body, sections].filter(Boolean).join("\n\n");

  const text = sections ? rest : rest + "\n";
  const head = title ? `# ${title}\n\n` : "";

  return `---\n${props}\n---\n\n${head}${text}`;
}
