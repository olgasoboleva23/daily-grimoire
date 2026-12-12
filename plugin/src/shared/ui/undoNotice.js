import { t } from "#/shared/i18n/index.js";
// Short task feedback, with Undo for actions that support it.
import { Notice } from "obsidian";

function message(mark, label, suffix = "") {
  const text = `${mark} ${label.slice(0, 40)}${suffix}`;

  if (!mark.startsWith("✓")) return text;
  const fragment = document.createDocumentFragment();
  const icon = fragment.appendChild(document.createElement("span"));

  icon.className = "ui-done-mark";
  icon.textContent = "✓";
  fragment.append(text.slice(1));
  return fragment;
}

export function taskNotice(mark, label, saved) {
  if (saved) new Notice(message(mark, label));
}

// the notice "<mark> <task>  Undo" for 8 s
export function undoNotice(mark, label, undo) {
  if (!undo) return;
  const frag = document.createDocumentFragment();

  frag.append(message(mark, label, "  "));
  const button = frag.appendChild(document.createElement("button"));

  button.textContent = t("common.actions.undo");
  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      const result = await undo();

      if (result === false) button.disabled = false;
      return result;
    } catch (error) {
      new Notice(String(error));
      button.disabled = false;
      throw error;
    }
  };

  new Notice(frag, 8000);
}
