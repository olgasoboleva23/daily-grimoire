<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed } from "vue";
import { quantityKind } from "#/entities/dish/index.js";
import { vTip } from "#/shared/ui/tooltip.js";

const range = defineModel({ type: Boolean, default: false });
const quantity = defineModel("quantity", { type: String, default: "" });
const canToggle = computed(() => range.value || !quantity.value
  || quantityKind(quantity.value) !== "text");

function toggle(event) {
  const enabled = !range.value;

  event.currentTarget.focus({ preventScroll: true });
  if (enabled && quantityKind(quantity.value) === "number") quantity.value += "–";
  if (!enabled && quantity.value.endsWith("–")) quantity.value = quantity.value.slice(0, -1);
  range.value = enabled;
}
</script>

<template>
  <button
    v-tip="tr('planning.recipes.range')"
    type="button"
    class="clickable-icon"
    role="switch"
    :aria-label="tr('planning.recipes.range')"
    :aria-checked="range"
    :disabled="!canToggle"
    @click="toggle"
  >
    <svg
      width="30"
      height="32"
      viewBox="0 0 30 32"
      :color="range ? 'var(--ui-primary-strong)' : 'var(--ui-text)'"
      stroke="currentColor"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="28"
        height="30"
        rx="6"
        fill="currentColor"
        :fill-opacity="range ? 0.12 : 0"
        :stroke-opacity="range ? 1 : 0.45"
        :stroke-width="range ? 1.75 : 0.75"
      />
      <g
        transform="tr(3 4)"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m2.5 10 2.7-2.5V17m4.3-5h4m3-2.4c.4-2.9 5.4-3.2 5.4 0 0 1.8-2.9 4.6-5.5 7.4H22" />
      </g>
    </svg>
  </button>
</template>
