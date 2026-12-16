<!-- Diary settings keep the editable marks separate from the saved diary export. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import HistoryExport from "#/shared/ui/HistoryWindow/HistoryExport.vue";
import UiFoldablePanel from "#/shared/ui/UiFoldablePanel/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldList from "#/shared/ui/UiFieldList/index.vue";
import { groupsFilled, useWrite } from "#/shared/ui/Window/index.ts";
import { saveMarks } from "#/entities/food-log/index.js";

const props = defineProps({
  readRange: { type: Function, required: true },
  marks: { type: Array, required: true },   // [{ id, icon, name }]
});
const emit = defineEmits(["done"]);

const COLUMNS = [
  { key: "icon", name: t("common.fields.icon"), wide: true },
  { key: "name", name: t("common.fields.name"), wide: true },
];
const v = reactive({ marks: props.marks.length ? props.marks.map(m => ({ ...m })) : [{}] });
const ready = computed(() => groupsFilled(v.marks, ["icon", "name"]));
const { busy, run } = useWrite(emit);

const save = () => run(() => saveMarks(v.marks));
</script>

<template>
  <UiWindow
    :title="t('widgets.food.settingsTitle')"
    frame-class="ui-history-window"
    :submit="t('common.actions.save')"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <UiFoldablePanel :title="t('common.fields.marks')" initially-open window-chevron>
      <UiFieldList v-model="v.marks" start-empty :columns="COLUMNS">
        <template #icon="{ group }">
          <UiFieldText v-model="group.icon" placeholder="🍫" />
        </template>
        <template #name="{ group }">
          <UiFieldText v-model="group.name" :placeholder="t('widgets.food.example')" />
        </template>
      </UiFieldList>
    </UiFoldablePanel>
    <HistoryExport name="food" :read-range="readRange" :submit="t('common.export.action')" />
  </UiWindow>
</template>
