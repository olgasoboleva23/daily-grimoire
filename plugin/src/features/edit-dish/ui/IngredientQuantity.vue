<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { watch } from "vue";
import IMask from "imask/holder";
import "imask/esm/masked/regexp";
import { normalizeRange } from "#/entities/dish/index.js";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";

const quantity = defineModel({ type: String, default: "" });
const unit = defineModel("unit", { type: String, default: "" });
const range = defineModel("range", { type: Boolean, default: false });
// Accept partial decimals and fractions while either end is being edited.
const bound = String.raw`(?:\d+(?:,\d*|\/\d*| \d*(?:\/\d*)?)?|\d* ?[¼½¾⅓⅔])?`;
const draft = new RegExp(`^~?\\s*${bound}(?:–${bound})?$`, "u");
let mask, field;

function sync(el) {
  if (!range.value) {
    mask?.destroy();
    mask = null;
  } else if (!mask) {
    mask = IMask(el, { mask: draft, prepare: normalizeRange });
    mask.on("accept", () => { quantity.value = mask.value; });
  } else if (mask.value !== quantity.value) {
    mask.value = quantity.value;
  }
}

const vRangeMask = {
  mounted(el) { field = el; sync(el); },
  updated: sync,
  beforeUnmount() { mask?.destroy(); },
};

// A full ingredient description pasted over a range must not lose words to the mask.
function paste(event) {
  if (!range.value) return;
  const text = event.clipboardData?.getData("text/plain");

  if (!text || draft.test(normalizeRange(text.trim()))) return;
  event.preventDefault();
  const { value, selectionStart, selectionEnd } = field;
  range.value = false;
  quantity.value = value.slice(0, selectionStart) + text + value.slice(selectionEnd);
  unit.value = "";
}

watch(range, enabled => {
  if (enabled && field?.ownerDocument.activeElement?.getAttribute("role") === "switch") {
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }
}, { flush: "post" });
</script>

<template>
  <UiFieldText
    v-range-mask
    :model-value="quantity"
    :aria-label="tr('planning.recipes.quantity')"
    placeholder="150–200"
    @update:model-value="!range && (quantity = $event)"
    @paste="paste"
  />
</template>
