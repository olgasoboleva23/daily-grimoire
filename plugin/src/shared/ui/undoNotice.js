// Short task feedback, with Undo for actions that support it.
import { Notice } from "obsidian";

const message = (mark, label) => `${mark} ${label.slice(0, 40)}`;

export function taskNotice(mark, label, saved) {
  if (saved) new Notice(message(mark, label));
}

// the notice "<mark> <task>  Undo" for 8 s
export function undoNotice(mark, label, undo) {
  if (!undo) return;
  const frag = document.createDocumentFragment();

  frag.append(`${message(mark, label)}  `);
  const button = frag.appendChild(document.createElement("button"));

  button.textContent = "Undo";
  button.onclick = undo;
  new Notice(frag, 8000);
}
