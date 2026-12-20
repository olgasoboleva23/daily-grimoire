<!-- A button (block ui-btn): its look is its kind (round, nav, pill, chip, toggle, text, add,
     rail; one block of styles each in index.scss next to it); on: ui-btn--on; jump: it grows on
     hover (an add one); mirrored: the nav
     chevron for "next"; title: its tooltip (v-tip; tip: pink on a blue place) and aria-label.
     block: fill the available width. With href, keep native link behaviour.
     A place's own classes: class="…" on it (Vue adds them after these). Its text is the slot; a
     click is the parent's @click -->
<script setup>
import { vTip } from "#/shared/ui/tooltip.js";

defineProps({
  kind: { type: String, default: "round" },
  on: { type: Boolean, default: false },
  mirrored: { type: Boolean, default: false },   // the nav chevron the other way: "next"
  block: { type: Boolean, default: false },
  jump: { type: Boolean, default: false },
  title: { type: String, default: null },
  tip: { type: String, default: "blue" },   // blue | pink | tap | none (keep the accessible name)
  tipFooter: { type: String, default: null },
});
</script>

<template>
  <component
    :is="'href' in $attrs ? 'a' : 'button'"
    v-tip="{ text: tip === 'none' ? null : title, pink: tip === 'pink',
             tap: tip === 'tap', footer: tipFooter }"
    :class="[
      'ui-btn',
      `ui-btn--${kind}`,
      { 'ui-btn--block': block, 'ui-btn--on': on,
        'ui-btn--mirrored': mirrored, 'ui-btn--jump': jump },
    ]"
    :aria-label="title"
  >
    <slot />
  </component>
</template>
