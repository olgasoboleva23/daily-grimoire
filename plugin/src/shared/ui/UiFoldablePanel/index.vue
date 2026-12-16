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
        class="ui-foldable-panel__toggle"
        :class="buttonClass"
        :aria-expanded="open"
        @click="open = !open"
      >
        <slot name="icon" />
        <span class="ui-grow">{{ title }}</span>
        <span v-if="count !== null" class="ui-foldable-panel__count">{{ count }}</span>
        <slot name="indicator" :open="open">
          <span class="ui-foldable-panel__chevron" aria-hidden="true" />
        </slot>
      </UiButton>
    </div>
    <slot v-if="open" />
  </div>
</template>
