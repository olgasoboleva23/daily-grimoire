<script setup>
import { inject } from "vue";
import { Platform } from "obsidian";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiConfirmButton from "#/shared/ui/UiConfirmButton.vue";

defineProps({
  title: { type: String, required: true },
  label: { type: String, required: true },
  immediate: Boolean,
  check: Boolean,
});
const emit = defineEmits(["run"]);
const close = inject("closeTaskMenu", null);

function run() {
  close?.();
  emit("run");
}
</script>

<template>
  <UiConfirmButton
    :title="title"
    :tip="close && !Platform.isMobile ? 'none' : undefined"
    :kind="check ? 'text' : 'round'"
    :prompt="Platform.isMobile && !immediate ? `Tap again: ${title}` : null"
    @confirm="run"
  >
    <template #default="{ armed }">
      <template v-if="armed">✓?</template>
      <UiCheckbox v-else-if="check" static />
      <slot v-else />
      <small v-if="!check || armed">{{ armed ? "Confirm" : label }}</small>
    </template>
  </UiConfirmButton>
</template>
