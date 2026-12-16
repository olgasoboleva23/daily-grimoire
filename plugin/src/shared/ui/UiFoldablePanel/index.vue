<script setup>
import { ref } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

const props = defineProps({
  initiallyOpen: Boolean,
  windowChevron: Boolean,
  title: { type: String, required: true },
  count: { type: Number, default: null },
  buttonClass: { type: String, default: null },
});
const open = ref(props.initiallyOpen);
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
          <svg
            v-if="windowChevron"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path :d="open ? 'm5 15 7-7 7 7' : 'm5 9 7 7 7-7'" />
          </svg>
          <span v-else class="ui-foldable-panel__chevron" aria-hidden="true" />
        </slot>
      </UiButton>
    </div>
    <slot v-if="open" />
  </div>
</template>
