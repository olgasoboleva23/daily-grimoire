// Show a Winx notification and give the caller a failed result.
import { Notice } from "obsidian";

export function say(text) {
  new Notice(`✦ ${text}`);
  return false;
}
