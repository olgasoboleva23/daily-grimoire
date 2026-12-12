<!-- A goal's key, weekly schedule and reminder. -->
<script setup>
import { computed, reactive, ref } from "vue";
import { confirm, filled, useWrite } from "#/shared/ui/Window/index.ts";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import UiFieldLinks from "#/shared/ui/UiFieldLinks.vue";
import UiDeleteButton from "#/shared/ui/UiDeleteButton/index.vue";
import { deleteGoal } from "../../operation/goal.js";

const props = defineProps({
  id: { type: Number, default: null }, before: { type: Object, default: null },
  taskIds: { type: Array, required: true },
  taskName: { type: Function, required: true },
  pickTask: { type: Function, required: true },
  saveWithTasks: { type: Function, required: true },
  isReferenced: { type: Function, required: true },
});
const emit = defineEmits(["done"]);
const record = props.before ?? {};
const values = reactive({
  key: record.key ?? "", name: record.name ?? "", min: record.min ?? "", plan: record.plan ?? "",
  days: [...(record.days ?? [])], perWeek: record.perWeek ?? null, remind: record.remind ?? "18:00",
});
const selected = ref([...props.taskIds]);
const mode = ref(record.perWeek ? "count" : "days");
const modes = [{ label: "Weekdays", value: "days" }, { label: "Times per week", value: "count" }];
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const { busy, run } = useWrite(emit);
const ready = computed(() => filled(values.key) && filled(values.name)
  && (mode.value === "days" || filled(values.perWeek)));
const save = () => run(() => {
  const input = mode.value === "count" ? { ...values, days: null } : { ...values, perWeek: null };

  return props.saveWithTasks(input, selected.value);
});
const remove = () => run(async () => {
  if (props.isReferenced(record.key) && !await confirm("Delete this goal?", [
    { name: "Linked tasks", text: "Tasks will keep their saved goal key." },
  ])) return false;
  return deleteGoal(props.id, props.before);
});
</script>

<template>
  <UiWindow
    :title="id ? 'Edit goal' : 'New goal'"
    :submit="id ? 'Save' : 'Add'"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <UiField name="Name"><UiFieldText v-model="values.name" /></UiField>
    <UiField name="Key"><UiFieldText v-model="values.key" :readonly="!!id" /></UiField>
    <UiFieldLinks
      v-model="selected"
      name="Задачи цели"
      :label="taskName"
      :pick="pickTask"
    />
    <UiField name="Schedule"><UiFieldChoice v-model="mode" :choices="modes" /></UiField>
    <UiField v-if="mode === 'days'" name="Weekdays">
      <div class="ui-flex ui-gap-s ui-wrap">
        <label v-for="(day, i) in weekdays" :key="day">
          <input v-model="values.days" type="checkbox" :value="i + 1">{{ day }}
        </label>
      </div>
    </UiField>
    <UiField v-else name="Times per week">
      <UiFieldText v-model="values.perWeek" type="number" />
    </UiField>
    <UiField name="Minimum"><UiFieldText v-model="values.min" /></UiField>
    <UiField name="Plan"><UiFieldText v-model="values.plan" type="lines" /></UiField>
    <UiField name="Remind at"><UiFieldText v-model="values.remind" type="time" /></UiField>
    <template #footer>
      <UiDeleteButton v-if="id" title="Delete goal" @delete="remove" />
    </template>
  </UiWindow>
</template>
