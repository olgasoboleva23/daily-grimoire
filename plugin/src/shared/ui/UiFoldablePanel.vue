<script setup>
import { ref } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

defineProps({
  title: { type: String, required: true },
  count: { type: Number, default: null },
  buttonClass: { type: String, default: null },
});
const open = ref(false);
</script>

<template>
  <div class="ui-foldable-panel">
    <div class="ui-foldable-panel__head">
      <UiButton
        kind="text"
        type="button"
        :class="buttonClass"
        :aria-expanded="open"
        @click="open = !open"
      >
        {{ title }}<template v-if="count !== null"> · {{ count }}</template>
        <span aria-hidden="true">{{ open ? " ▾" : " ▸" }}</span>
      </UiButton>
    </div>
    <slot v-if="open" />
  </div>
</template>
