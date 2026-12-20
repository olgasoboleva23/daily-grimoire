<script setup>
import { computed, ref } from "vue";
import { Platform } from "obsidian";
import { t } from "#/shared/i18n/index.js";
import UiFieldChoice from "../UiFieldChoice/index.vue";
import UiWindow from "../UiWindow/index.vue";

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, required: true },
  rows: { type: Array, required: true },
  format: { type: String, required: true },
  csv: { type: String, required: true },
  toon: { type: String, required: true },
});
defineEmits(["done"]);

// Switching examples must never change the export form underneath.
const view = ref(props.format);
const choices = [
  { value: "csv", label: Platform.isPhone ? "CSV" : t("common.export.file", { format: "CSV" }) },
  { value: "toon", label: Platform.isPhone ? "TOON" : t("common.export.file", { format: "TOON" }) },
];
const explanation = computed(() => {
  if (view.value === "toon") return t("common.export.toon");
  return t(Object.values(props.rows[0]).some(Array.isArray)
    ? "common.export.csvLists" : "common.export.csv");
});

// Colour spans only. The text, including CSV quoting and TOON indentation, stays intact.
const token = /("(?:\\.|[^"\\])*"|\d{4}-\d\d-\d\d|\d+(?:\.\d+)?|[\p{L}_]+)/gu;
const parts = computed(() => {
  return props[view.value].split(token).map((word, i, words) => {
    if (i % 2 === 0) return { word };
    if ([":", "["].includes(words[i + 1][0])) return { word, kind: "field" };
    if (/^(?:true$|false$|null$|\d)/.test(word)) return { word, kind: "number" };
    return { word, kind: /^[a-z]/.test(word) ? "label" : "value" };
  });
});
</script>

<template>
  <UiWindow :title="t('common.export.example', { title })" frame-class="ui-export-example">
    <div>{{ description }} {{ t("common.export.sample") }}</div>
    <UiFieldChoice
      v-model="view"
      grouped
      :label="t('common.export.views')"
      :choices="choices"
    />
    <pre :key="view" tabindex="0"><span
      v-for="({ word, kind }, i) in parts"
      :key="i"
      :class="kind"
    >{{ word }}</span></pre>
    <div class="ui-export-example__note">{{ explanation }}</div>
  </UiWindow>
</template>
