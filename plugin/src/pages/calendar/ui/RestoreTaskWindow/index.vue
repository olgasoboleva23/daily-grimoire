<script setup>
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
    title="Вернуть из архива"
    :submit="editDates ? 'Восстановить' : 'Выбрать дату'"
    :ready="ready"
    @submit="choose"
  >
    <UiField name="Задача" :text="task.name" />
    <template v-if="copies.length > 1">
      <p v-if="editDates">Оставьте поле пустым, чтобы вернуть эту копию без даты.</p>
      <UiField
        v-for="(previous, index) in copies"
        :key="index"
        :name="`Копия ${index + 1}`"
        :description="previous ? `Была запланирована на ${previous}` : 'Раньше без даты'"
      >
        <UiFieldText
          v-if="editDates"
          v-model="dates[index]"
          type="date"
          :min="today"
          :aria-label="`Новая дата для копии ${index + 1}`"
        />
      </UiField>
    </template>
    <template #footer>
      <UiButton kind="chip" @click="$emit('done', 'later')">Поставить дату позже</UiButton>
    </template>
  </UiWindow>
</template>
