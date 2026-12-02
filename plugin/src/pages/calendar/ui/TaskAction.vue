<script setup>
import UiIcon from "#/shared/ui/UiIcon.vue";
import { computed, inject } from "vue";
import { Platform } from "obsidian";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiConfirmButton from "#/shared/ui/UiConfirmButton.vue";

const props = defineProps({
  title: { type: String, required: true },
  label: { type: String, required: true },
  immediate: Boolean,
  check: Boolean,
});
const emit = defineEmits(["run"]);
const close = inject("closeTaskMenu", null);
const prompt = computed(() => {
  if (props.immediate || (!close && !Platform.isMobile)) return null;
  return `${Platform.isMobile ? "Tap" : "Click"} again: ${props.title}`;
});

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
    :prompt="prompt"
    @confirm="run"
  >
    <template #default="{ armed }">
      <template v-if="armed"><UiIcon name="done" />?</template>
      <UiCheckbox v-else-if="check" static />
      <slot v-else />
      <small v-if="!check || armed">{{ armed ? "Confirm" : label }}</small>
    </template>
  </UiConfirmButton>
</template>
