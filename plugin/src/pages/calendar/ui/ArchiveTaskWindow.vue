<script setup>
import { ref } from "vue";
import { t } from "#/shared/i18n/index.js";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";

const props = defineProps({
  name: { type: String, required: true },
  eligible: { type: Array, required: true },
  kept: { type: Array, required: true },
});
defineEmits(["done"]);
const include = ref(true);
const label = t("planning.calendar.archiveChildren", { count: props.eligible.length });
</script>

<template>
  <UiWindow
    :title="t('planning.calendar.archiveParent', { name })"
    :submit="t('planning.calendar.archiveTask')"
    @submit="$emit('done', include ? eligible : [])"
  >
    <UiField :name="label" toggle>
      <input v-model="include" type="checkbox" :aria-label="label">
    </UiField>
    <UiField v-if="kept.length" :name="t('planning.calendar.keptTasks')" :text="kept.join(', ')" />
  </UiWindow>
</template>
