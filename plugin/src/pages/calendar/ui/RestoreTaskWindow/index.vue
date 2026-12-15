<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";

defineProps({
  task: { type: Object, required: true },
});
const emit = defineEmits(["done"]);
</script>

<template>
  <UiWindow
    :title="tr('planning.calendar.restoreTask')"
    :submit="tr('planning.calendar.chooseDate')"
    @submit="emit('done', 'date')"
  >
    <UiField :name="tr('planning.calendar.task')" :text="task.name" />
    <template #footer>
      <UiButton kind="chip" @click="$emit('done', 'later')">
        {{ tr("planning.calendar.dateLater") }}
      </UiButton>
    </template>
  </UiWindow>
</template>
