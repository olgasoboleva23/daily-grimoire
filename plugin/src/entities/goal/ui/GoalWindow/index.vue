<!-- A goal's key, weekly schedule and reminder. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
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
const modes = [
  { label: t("widgets.goals.weekdays"), value: "days" },
  { label: t("widgets.goals.weeklyCount"), value: "count" },
];
const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
  .map(day => t(`widgets.day.${day}`));
const { busy, run } = useWrite(emit);
const ready = computed(() => filled(values.key) && filled(values.name)
  && (mode.value === "days" || filled(values.perWeek)));
const save = () => run(() => {
  const input = mode.value === "count" ? { ...values, days: null } : { ...values, perWeek: null };

  return props.saveWithTasks(input, selected.value);
});
const remove = () => run(async () => {
  if (props.isReferenced(record.key) && !await confirm(t("widgets.goals.confirmDelete"), [
    { name: t("widgets.goals.links"), text: t("widgets.goals.keepKey") },
  ])) return false;
  return deleteGoal(props.id, props.before);
});
</script>

<template>
  <UiWindow
    :title="id ? t('widgets.goals.edit') : t('widgets.goals.new')"
    :submit="id ? t('common.actions.save') : t('common.actions.add')"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <UiField :name="t('common.fields.name')"><UiFieldText v-model="values.name" /></UiField>
    <UiField :name="t('common.fields.key')">
      <UiFieldText v-model="values.key" :readonly="!!id" />
    </UiField>
    <UiFieldLinks
      v-model="selected"
      :name="t('widgets.goals.tasks')"
      :label="taskName"
      :pick="pickTask"
    />
    <UiField :name="t('widgets.goals.schedule')">
      <UiFieldChoice v-model="mode" :choices="modes" />
    </UiField>
    <UiField v-if="mode === 'days'" :name="t('widgets.goals.weekdays')">
      <div class="ui-flex ui-gap-s ui-wrap">
        <label v-for="(day, i) in weekdays" :key="day">
          <input v-model="values.days" type="checkbox" :value="i + 1">{{ day }}
        </label>
      </div>
    </UiField>
    <UiField v-else :name="t('widgets.goals.weeklyCount')">
      <UiFieldText v-model="values.perWeek" type="number" />
    </UiField>
    <UiField :name="t('widgets.goals.minimum')"><UiFieldText v-model="values.min" /></UiField>
    <UiField :name="t('widgets.goals.plan')">
      <UiFieldText v-model="values.plan" type="lines" />
    </UiField>
    <UiField :name="t('widgets.goals.remindAt')">
      <UiFieldText v-model="values.remind" type="time" />
    </UiField>
    <template #footer>
      <UiDeleteButton v-if="id" :title="t('widgets.goals.delete')" @delete="remove" />
    </template>
  </UiWindow>
</template>
