<script setup>
import { t } from "#/shared/i18n/index.js";
import UiButton from "./UiButton/index.vue";

defineProps({
  previous: { type: String, required: true },
  next: { type: String, required: true },
  today: { type: String, default: () => t("common.dates.today") },
  todayTitle: { type: String, default: () => t("common.dates.today") },
});
defineEmits(["step", "today"]);
</script>

<template>
  <UiButton kind="nav" :title="previous" @click="$emit('step', -1)">‹</UiButton>
  <slot />
  <UiButton
    kind="nav"
    :title="next"
    mirrored
    @click="$emit('step', 1)"
  >›</UiButton>
  <UiButton
    v-if="today"
    kind="chip"
    :title="todayTitle"
    @click="$emit('today')"
  >
    {{ today }}
  </UiButton>
</template>
