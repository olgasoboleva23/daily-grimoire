<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../../lib/calendarDate.js";
import { computed, ref } from "vue";
import { Task } from "#/entities/task/index.js";
import { isDate } from "#/shared/lib/dates.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";

const props = defineProps({
  task: { type: Object, required: true },
  today: { type: String, required: true },
});
const emit = defineEmits(["done"]);
const copies = props.task.rec.archived.map(line => {
  const task = new Task(line.split("\n", 1)[0]);

  return task.date ?? task.fields.start;
});
const dates = ref(copies.map(() => ""));
const editDates = ref(false);
const ready = computed(() =>
  dates.value.every(date => !date || (isDate(date) && date >= props.today)));

function choose() {
  if (copies.length <= 1) emit("done", "date");
  else if (editDates.value) emit("done", dates.value.map(date => date || null));
  else editDates.value = true;
}
</script>

<template>
  <UiWindow
    :title="tr('planning.calendar.restoreTask')"
    :submit="editDates ? tr('planning.calendar.restore') : tr('planning.calendar.chooseDate')"
    :ready="ready"
    @submit="choose"
  >
    <UiField :name="tr('planning.calendar.task')" :text="task.name" />
    <template v-if="copies.length > 1">
      <p v-if="editDates">{{ tr("planning.calendar.restoreUndated") }}</p>
      <UiField
        v-for="(previous, index) in copies"
        :key="index"
        :name="tr('planning.calendar.copyNumber', { number: index + 1 })"
        :description="previous ? tr('planning.calendar.previousDate', {
          date: calendarDate(previous, { day: 'numeric', month: 'short', year: 'numeric' }),
        }) : tr('planning.calendar.previouslyUndated')"
      >
        <UiFieldText
          v-if="editDates"
          v-model="dates[index]"
          type="date"
          :min="today"
          :aria-label="tr('planning.calendar.copyDate', { number: index + 1 })"
        />
      </UiField>
    </template>
    <template #footer>
      <UiButton kind="chip" @click="$emit('done', 'later')">
        {{ tr("planning.calendar.dateLater") }}
      </UiButton>
    </template>
  </UiWindow>
</template>
