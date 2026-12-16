// Open a Daily Grimoire form in the active Obsidian window, including from note commands.
import { Component, Platform, ItemView } from "obsidian";
import type { Component as VueComponent } from "vue";
import { useVueApp } from "#/shared/lib/vueApp.ts";
import { app } from "#/shared/host/index.js";
import { UI_VIEW } from "#/shared/config/index.js";
import WindowFrame from "./WindowFrame.vue";

type Props = Record<string, unknown>;
type Finish = (result: unknown) => void;

interface Frame { open(component: VueComponent, props: Props, finish: Finish): void }

export const WINDOW = "uiWindow";

// Enter in a window: its submit, even with nothing focused; in a textarea, a new line
export function enterKey(e: Pick<KeyboardEvent, "target" | "preventDefault">, submit?: () => void) {
  const target = e.target as HTMLElement | null;

  if (target?.tagName === "TEXTAREA" && !target.classList.contains("ui-field-text__input")) return;
  e.preventDefault();
  submit?.();
}

const windows = new Map<() => void, HTMLElement>();

export function closeWindows(target?: HTMLElement) {
  for (const [close, host] of [...windows].reverse()) {
    if (!target || target === host) close();
  }
}

// A stylesheet can be shared by nested dialogs, but only within its own document.
let windowStyles: string;
const sheets = new WeakMap<Document, CSSStyleSheet>();

export function setWindowStyles(css: string) {
  windowStyles = css;
}

function windowSheet(doc: Document) {
  let sheet = sheets.get(doc);

  if (!sheet) {
    const win = doc.defaultView as Window & { CSSStyleSheet: typeof CSSStyleSheet };

    sheet = new win.CSSStyleSheet();
    sheet.replaceSync(windowStyles);
    sheets.set(doc, sheet);
  }

  return sheet;
}

let frame: Frame = {
  open(component, props, finish) {
    const view = app?.workspace?.getActiveViewOfType?.(ItemView);
    const pane = !Platform.isMobile && view?.getViewType() === UI_VIEW ? view.contentEl : null;
    const doc = pane?.ownerDocument ?? window.activeDocument ?? document;
    const target = pane ?? doc.body;
    const owner = new Component();
    let back = doc.activeElement as HTMLElement | null;

    while (back?.shadowRoot?.activeElement) back = back.shadowRoot.activeElement as HTMLElement;
    const close = () => done(null);

    function done(result: unknown) {
      if (!windows.delete(close)) return;
      owner.unload();
      if ((!pane || app.workspace.getActiveViewOfType(ItemView) === view) && back?.isConnected)
        back.focus({ preventScroll: true });
      finish(result);
    }

    windows.set(close, target);
    owner.load();
    const host = target.createDiv({ cls: "ui-window-host" });
    const root = host.attachShadow({ mode: "open" });

    host.toggleAttribute("data-mobile", Platform.isMobile);
    host.toggleAttribute("data-phone", Platform.isPhone);
    host.dataset.ignoreSwipe = "true";
    root.adoptedStyleSheets = [windowSheet(doc)];
    useVueApp(owner, root, WindowFrame, {
      props: { inTab: !!pane, owner, content: component, fields: props, onDone: done },
    });
    owner.register(() => host.remove());
  },
};

// the frame windows open in from now on; returns the one it replaces (a test puts it back)
export function setFrame(next: Frame): Frame {
  const was = frame;

  frame = next;
  return was;
}

export const openWindow = (component: VueComponent, props: Props = {}) =>
  new Promise<unknown>(resolve => frame.open(component, props, resolve));

export { confirm } from "../ConfirmWindow/confirm.js";

export { openHistory } from "../HistoryWindow/open.js";

export { askValue } from "../FieldWindow/ask.js";

export { filled, groupsFilled } from "../UiWindow/ready.js";

export { useWrite } from "../UiWindow/write.js";
