<script setup>
import { Platform } from "obsidian";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiConfirmButton from "#/shared/ui/UiConfirmButton.vue";

defineProps({
  title: { type: String, required: true },
  label: { type: String, required: true },
  immediate: Boolean,
  check: Boolean,
});
defineEmits(["run"]);
</script>

<template>
  <UiConfirmButton
    :title="title"
    :kind="check ? 'text' : 'round'"
    :prompt="Platform.isMobile && !immediate ? `Tap again: ${title}` : null"
    @confirm="$emit('run')"
  >
    <template #default="{ armed }">
      <template v-if="armed">✓?</template>
      <UiCheckbox v-else-if="check" static />
      <slot v-else />
      <small v-if="Platform.isMobile && (!check || armed)">{{ armed ? "Confirm" : label }}</small>
    </template>
  </UiConfirmButton>
</template>
