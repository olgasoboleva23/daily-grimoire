// v-tip="text": Obsidian's tooltip on hover (setTooltip: drawn on the body, so nothing clips
// it). The Winx tooltip (shared/styles/_tooltip.scss) is blue over the pink paper.
// v-tip.pink for a blue place (Missed, today); v-tip:bottom puts it below. The value may be
// { text, footer, pink, placement } when a component decides (UiButton). Nothing for an empty text;
// it comes after 100 ms (Obsidian's own is slower at first).
import { displayTooltip, setTooltip } from "obsidian";

const shadows = new WeakMap();

function labelIsClipped(el) {
  if (el.scrollWidth > el.clientWidth) return true;
  const row = el.parentElement;
  const box = row.getBoundingClientRect(), label = el.getBoundingClientRect();

  if (label.right > box.right || label.left < box.left) return true;
  if (row.scrollWidth <= row.clientWidth) return false;

  // A trailing sticker can push the ellipsis onto the last letters of an otherwise fitting name.
  const ctx = el.ownerDocument.createElement("canvas").getContext("2d");
  ctx.font = el.ownerDocument.defaultView.getComputedStyle(row).font;
  return label.right > box.right - ctx.measureText("…").width;
}

const tip = (el, { value, arg, modifiers }) => {
  const { text, footer, pink = modifiers.pink, placement = arg ?? "top" } =
    typeof value === "object" && value ? value : { text: value };

  if (!text && !shadows.has(el)) return;

  const classes = ["ui-tooltip", ...(pink ? ["ui-tooltip--pink"] : [])];

  const options = { classes, placement };

  // A clipped inline label is checked on hover against its parent's current width.
  if (!modifiers.clipped) {
    setTooltip(el, footer ? `${text}\n${footer}` : text ?? "", { ...options, delay: 100 });
  }

  const existing = shadows.get(el);

  if (existing) {
    Object.assign(existing, { text, footer, options });
    if (!text) existing.hide();
    return;
  }

  if (!footer && !modifiers.clipped && !el.getRootNode().host) return;

  // setTooltip delegates hover to body, where a shadow child is retargeted to its host.
  const win = el.ownerDocument.defaultView;
  const state = { text, footer, options, timer: null, shown: null };
  const hide = () => {
    win.clearTimeout(state.timer);
    state.shown?.remove();
    state.shown = null;
  };

  const hoverTarget = modifiers.clipped ? el.parentElement : el;
  const enter = modifiers.clipped ? "pointerover" : "pointerenter";
  const leave = modifiers.clipped ? "pointerout" : "pointerleave";
  const show = event => {
    if (modifiers.clipped && event.target.hasAttribute("aria-label")) return;
    if (event.pointerType === "touch") return;
    hide();
    state.timer = win.setTimeout(() => {
      if (!state.text || !el.isConnected) return;
      if (modifiers.clipped && !labelIsClipped(el)) return;

      let content = state.text;

      if (state.footer) {
        content = el.ownerDocument.createDocumentFragment();
        const footerEl = el.ownerDocument.createElement("strong");
        footerEl.textContent = state.footer;
        content.append(state.text, footerEl);
      }

      displayTooltip(hoverTarget, content, {
        ...state.options, classes: [...state.options.classes],
      });
      state.shown = el.ownerDocument.querySelector(".tooltip.ui-tooltip");
    }, 100);
  };

  hoverTarget.addEventListener(enter, show);
  hoverTarget.addEventListener(leave, hide);
  hoverTarget.addEventListener("pointerdown", hide);
  shadows.set(el, Object.assign(state, { hide, dispose: () => {
    hide();
    hoverTarget.removeEventListener(enter, show);
    hoverTarget.removeEventListener(leave, hide);
    hoverTarget.removeEventListener("pointerdown", hide);
    shadows.delete(el);
  } }));
};

export const vTip = {
  mounted: tip, updated: tip,
  beforeUnmount: el => shadows.get(el)?.dispose(),
};
