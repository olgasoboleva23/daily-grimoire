// Keep the stored value single-line. The browser wraps text to the cell's current width.
function keepSingleLine(event) {
  const el = event.currentTarget;

  if (el.value.includes("\n")) el.value = el.value.replaceAll("\n", "");
}

// Older mobile webviews size a textarea by rows even when its text wraps.
const observers = new WeakMap();

function fit(el) {
  if (!el.clientWidth) return;
  const border = el.offsetHeight - el.clientHeight;
  el.style.removeProperty("height");
  el.style.height = `${el.scrollHeight + border}px`;
}

export const vSoftWrap = {
  mounted(el) {
    el.addEventListener("input", keepSingleLine, true);
    const win = el.ownerDocument.defaultView;

    if (win.CSS?.supports?.("field-sizing", "content")) return;
    let width;
    const observer = new win.ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      fit(el);
    });
    observers.set(el, observer);
    observer.observe(el);
    el.addEventListener("input", resize);
    fit(el);
  },
  updated(el, { value, oldValue }) {
    if (value !== oldValue && observers.has(el)) fit(el);
  },
  unmounted(el) {
    el.removeEventListener("input", keepSingleLine, true);
    el.removeEventListener("input", resize);
    observers.get(el)?.disconnect();
    observers.delete(el);
  },
};

function resize(event) { fit(event.currentTarget); }
