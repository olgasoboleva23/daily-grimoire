<script setup>
import { computed, ref } from "vue";
import { encode } from "@toon-format/toon";
import { stringify } from "csv-stringify/browser/esm/sync";
import { Notice } from "obsidian";
import { t } from "#/shared/i18n/index.js";
import { addDays, isDate, todayYmd } from "#/shared/lib/dates.js";
import { saveFile } from "#/shared/host/index.js";
import UiButton from "../UiButton/index.vue";
import UiField from "../UiField/index.vue";
import UiFieldText from "../UiFieldText/index.vue";
import UiFieldChoice from "../UiFieldChoice/index.vue";
import UiFoldablePanel from "../UiFoldablePanel/index.vue";
import { useWrite } from "../UiWindow/write.js";

const props = defineProps({
  name: { type: String, required: true },
  rows: { type: Array, required: true },
  fields: { type: Function, required: true },
});
const formats = [{ value: "csv", label: "CSV" }, { value: "toon", label: "TOON" }];
const format = ref("csv");
const to = ref(todayYmd());
const from = ref(addDays(to.value, -29));
const { busy, run } = useWrite((_, path) => new Notice(t("common.export.saved", { path })));
const valid = computed(() => isDate(from.value) && isDate(to.value) && from.value <= to.value);
const inRange = ({ date }) => date >= from.value && date <= to.value;
const problem = computed(() => {
  if (!valid.value) return t("common.export.invalid");
  return props.rows.some(inRange) ? "" : t("common.export.empty");
});

function save() {
  if (problem.value) return;
  return run(() => {
    const rows = props.rows.filter(inRange)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(row => props.fields(row));
    const text = format.value === "toon" ? encode(rows)
      : stringify(rows, {
        header: true, bom: true, escape_formulas: true,
        record_delimiter: "windows", quoted_match: /[\r\n]/,
      });

    return saveFile(`${props.name}_${from.value}_${to.value}.${format.value}`, text);
  });
}
</script>

<template>
  <UiFoldablePanel :title="t('common.export.title')">
    <template #icon>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5" />
      </svg>
    </template>
    <template #indicator="{ open }">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <path :d="open ? 'm5 15 7-7 7 7' : 'm5 9 7 7 7-7'" />
      </svg>
    </template>
    <UiField :name="t('common.export.from')">
      <UiFieldText v-model="from" type="date" :aria-label="t('common.export.from')" />
    </UiField>
    <UiField :name="t('common.export.to')">
      <UiFieldText v-model="to" type="date" :aria-label="t('common.export.to')" />
    </UiField>
    <UiField :name="t('common.export.format')">
      <UiFieldChoice
        v-model="format"
        grouped
        :choices="formats"
        :label="t('common.export.format')"
      />
    </UiField>
    <div class="ui-window__buttons">
      <span class="ui-grow" role="status">{{ problem }}</span>
      <UiButton
        kind="text"
        type="button"
        class="mod-cta"
        :disabled="busy || !!problem"
        @click="save"
      >{{ t("common.actions.save") }}</UiButton>
    </div>
  </UiFoldablePanel>
</template>
