<!-- a card of the panel: its title, then its tasks (the slot) -->
<script setup>
import { ref } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

defineProps({
  title: { type: String, required: true },
  foldCount: { type: Number, default: null },
});
const open = ref(false);
</script>

<template>
  <div class="ui-cal__group-card">
    <UiButton
      v-if="foldCount !== null"
      kind="text"
      class="ui-cal__group"
      :aria-expanded="open"
      @click="open = !open"
    >{{ title }} · {{ foldCount }} {{ open ? "▾" : "▸" }}</UiButton>
    <div v-else class="ui-cal__group">{{ title }}</div>
    <slot v-if="foldCount === null || open" />
  </div>
</template>
