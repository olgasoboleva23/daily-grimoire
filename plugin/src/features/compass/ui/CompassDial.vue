<script setup>
import { inject, onMounted, ref } from "vue";
import { t, tm } from "#/shared/i18n/index.js";
import { WINDOW } from "#/shared/ui/Window/index.ts";

const frame = inject(WINDOW);
const cover = ref(null);
const signs = tm("app.compass.signs");
const selected = ref(null);
const current = ref(0);
const buttons = [];

// The detail sheet has six columns and six rows, so adjacent cells are 20% apart.
const position = i => `${(i % 6) * 20}% ${Math.floor(i / 6) * 20}%`;

function show(index) {
  current.value = index;
  selected.value = index;
}

function step(delta) {
  show((current.value + delta + signs.length) % signs.length);
  buttons[current.value]?.focus({ preventScroll: true });
}

function hide() {
  selected.value = null;
  buttons[current.value]?.focus({ preventScroll: true });
}

// Keep the face mounted until the lid covers it. Obsidian may still unload the whole tab.
onMounted(() => {
  if (!cover.value.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lid = cover.value.animate([{ transform: "rotateX(0)" }, { transform: "rotateX(103deg)" }],
    { duration: 580, easing: "cubic-bezier(.44,0,.39,1)", fill: "both" });

  frame.onDismiss?.(() => {
    if (lid.playbackRate < 0) return;
    lid.onfinish = frame.close;
    lid.reverse();
  });
});
</script>

<template>
  <div
    class="ui-compass__dial"
    role="group"
    :aria-label="t('app.compass.symbols')"
    @keydown.left.prevent="step(-1)"
    @keydown.right.prevent="step(1)"
  >
    <button
      v-for="(name, i) in signs"
      :key="name"
      :ref="el => buttons[i] = el"
      class="ui-compass__sign"
      :style="{ transform: 'rotate(' + i * 10 + 'deg)' }"
      :title="name"
      :aria-label="name"
      :aria-pressed="selected === i"
      :tabindex="current === i ? 0 : -1"
      @click="selected === i ? hide() : show(i)"
    />
    <button
      v-if="selected !== null"
      class="ui-compass__detail"
      :title="t('app.compass.hide')"
      :aria-label="t('app.compass.hide')"
      @click="hide"
    >
      <span
        class="ui-compass__art"
        :style="{ backgroundPosition: position(selected) }"
      />
      <span aria-live="polite">{{ signs[selected] }}</span>
    </button>
    <div ref="cover" class="ui-compass__cover" />
  </div>
</template>
