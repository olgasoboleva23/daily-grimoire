<script setup>
import { inject } from "vue";
import { Platform } from "obsidian";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

defineProps({
  title: { type: String, required: true },
  label: { type: String, required: true },
  check: Boolean,
  checked: Boolean,
});
const emit = defineEmits(["run"]);
const close = inject("closeTaskMenu", null);

function run() {
  close?.();
  emit("run");
}
</script>

<template>
  <UiButton
    :title="title"
    :tip="close && !Platform.isMobile ? 'none' : undefined"
    :kind="check || (close && Platform.isMobile) ? 'text' : 'round'"
    @click="run"
  >
    <UiCheckbox v-if="check" :mark="checked ? '✅' : '☐'" static />
    <slot v-else />
    <small v-if="!check">{{ label }}</small>
  </UiButton>
</template>
