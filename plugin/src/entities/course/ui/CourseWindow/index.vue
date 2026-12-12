<!-- A medication course's window, new or edit (opened by open.js): the Medicines stacked, each
     its Name, Dose, Утром / Днём / Вечером (none ticked: once at any time), Meal, Days; + one
     more, × one off; then Start and Notes. Create / Save greyed until every medicine has a name.
     Days that don't read (contract.course): the notice, the window stays with what was typed. New
     resolves the new course's id (createCourse); edit "saved", "changed" or "gone" (saveCourse,
     against `before`: the values as read when the window opened; the notices are the write's) -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import cloneDeep from "lodash/cloneDeep.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../../contract/course.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import UiFieldList from "#/shared/ui/UiFieldList/index.vue";
import { groupsFilled, useWrite } from "#/shared/ui/Window/index.ts";
import { createCourse, saveCourse } from "../../operation/course.js";

const props = defineProps({
  id: { type: Number, default: null },          // edit: its id
  values: { type: Object, default: null },      // edit: formValues(record)
  before: { type: Object, default: null },      // edit: those values as read
});
const emit = defineEmits(["done"]);

const TIMES = [
  { key: "morning", name: t("common.dates.morning"), description: t("widgets.course.anyTimeHint") },
  { key: "day", name: t("widgets.course.daytime"), description: "" },
  { key: "evening", name: t("common.dates.evening"), description: "" },
];
const MEALS = [
  [t("widgets.course.before"), "before"], [t("widgets.course.after"), "after"],
  [t("widgets.course.bedtime"), "sleep"], [t("widgets.course.anyMeal"), "any"],
].map(([label, value]) => ({ label, value }));
// a copy (the values are JSON data): the window never changes what it was given
const v = reactive(props.values ? cloneDeep(props.values)
  : { meds: [], start: "", notes: "" });
const ready = computed(() => groupsFilled(v.meds, ["name"]));
const { busy, run } = useWrite(emit);

const save = () => run(() => {
  const result = contract.course(v);

  if (!result.valid) return void say(result.problem);
  return props.id ? saveCourse(props.id, v, props.before) : createCourse(v);
});
</script>

<template>
  <UiWindow
    :title="id ? t('widgets.course.edit') : t('widgets.course.new')"
    :submit="id ? t('common.actions.save') : t('common.actions.create')"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <UiFieldList v-slot="{ group }" v-model="v.meds" :name="t('widgets.course.medicines')">
      <UiField :name="t('common.fields.name')">
        <UiFieldText v-model="group.name" :placeholder="t('widgets.course.nameExample')" />
      </UiField>
      <UiField :name="t('widgets.course.dose')">
        <UiFieldText v-model="group.dose" :placeholder="t('widgets.course.doseExample')" />
      </UiField>
      <UiField
        v-for="time in TIMES"
        :key="time.key"
        :name="time.name"
        :description="time.description"
        toggle
      >
        <input v-model="group[time.key]" type="checkbox" :aria-label="time.name">
      </UiField>
      <UiField :name="t('widgets.course.meal')">
        <UiFieldChoice v-model="group.meal" :choices="MEALS" />
      </UiField>
      <UiField :name="t('widgets.course.days')">
        <UiFieldText v-model="group.ranges" :placeholder="t('widgets.course.rangesHint')" />
      </UiField>
    </UiFieldList>
    <UiField :name="t('widgets.course.start')">
      <UiFieldText v-model="v.start" :placeholder="t('widgets.course.startHint')" />
    </UiField>
    <UiField :name="t('common.fields.notes')">
      <UiFieldText
        v-model="v.notes"
        type="lines"
        :placeholder="t('widgets.course.notesPlaceholder')"
      />
    </UiField>
  </UiWindow>
</template>
