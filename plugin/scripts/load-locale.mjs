import { readFileSync } from "node:fs";
import { parse } from "yaml";

export const localeFile = /[/\\]locales[/\\][^/\\]+[/\\][^/\\]+\.yaml$/;

export function loadLocale(path) {
  return JSON.stringify(parse(readFileSync(path, "utf8")));
}
