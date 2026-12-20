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
import UiIcon from "../UiIcon.vue";
import { useWrite } from "../UiWindow/write.js";
import { openWindow } from "../Window/index.ts";
import ExportExample from "./ExportExample.vue";

const props = defineProps({
  name: { type: String, required: true },
  example: { type: Object, required: true },
  rows: { type: Array, default: null },
  fields: { type: Function, default: null },
  readRange: { type: Function, default: null },
  submit: { type: String, default: () => t("common.actions.save") },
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
  if (props.readRange) return "";
  return props.rows.some(inRange) ? "" : t("common.export.empty");
});

function serialize(rows, extension) {
  return extension === "toon" ? encode(rows)
    : stringify(rows, {
      header: true, bom: true, escape_formulas: true, cast: { boolean: String },
      record_delimiter: "windows", quoted_match: /[\r\n]/,
    });
}

function preview() {
  const { title, description, rows } = props.example;

  return openWindow(ExportExample, {
    title, description, rows, format: format.value,
    csv: serialize(rows, "csv"), toon: serialize(rows, "toon"),
  });
}

function save() {
  if (problem.value) return;
  const range = { from: from.value, to: to.value };
  const extension = format.value;

  return run(async () => {
    const rows = props.readRange ? await props.readRange(range) : props.rows.filter(inRange)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(row => props.fields(row));

    if (!rows.length) {
      new Notice(t("common.export.empty"));
      return;
    }

    const file = `${props.name}_${range.from}_${range.to}.${extension}`;

    return saveFile(file, serialize(rows, extension));
  });
}
</script>

<template>
  <UiFoldablePanel :title="t('common.export.title')" window-chevron @keydown.enter.stop>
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
    <UiField :name="t('common.export.from')">
      <UiFieldText v-model="from" type="date" :aria-label="t('common.export.from')" />
    </UiField>
    <UiField :name="t('common.export.to')">
      <UiFieldText v-model="to" type="date" :aria-label="t('common.export.to')" />
    </UiField>
    <UiField :name="t('common.export.format')">
      <UiButton
        kind="text"
        type="button"
        class="clickable-icon"
        :title="t('common.export.preview')"
        @click="preview"
      >
        <UiIcon name="info" />
      </UiButton>
      <UiFieldChoice
        v-model="format"
        grouped
        :choices="formats"
        :label="t('common.export.format')"
      />
    </UiField>
    <div class="ui-history-window__actions ui-row ui-wrap ui-gap-m">
      <span class="ui-grow" role="status">{{ problem }}</span>
      <UiButton
        kind="text"
        type="button"
        class="mod-cta"
        :disabled="busy || !!problem"
        @click="save"
      >{{ submit }}</UiButton>
    </div>
  </UiFoldablePanel>
</template>
