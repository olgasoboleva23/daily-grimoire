<!-- A titled history of dated values, newest first. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, ref } from "vue";
import HistoryExport from "./HistoryExport.vue";
import UiAddForm from "#/shared/ui/UiAddForm/index.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import { useWrite } from "#/shared/ui/UiWindow/write.js";

defineOptions({ inheritAttrs: false });
const props = defineProps({
  title: { type: String, required: true },
  editable: Boolean,
  exportData: { type: Object, default: null },
  editTitle: { type: String, default: () => t("common.actions.editDate") },
  editor: { type: Object, default: null },
  entries: { type: Array, required: true },
});
const emit = defineEmits(["done"]);
const { busy, run } = useWrite(emit);
const editing = ref(null);
const draft = ref("");
const editTitle = computed(() => props.editor?.title ?? props.editTitle);
const rows = computed(() => [...props.entries].sort((a, b) => b.date.localeCompare(a.date)));

function edit(row) {
  if (!props.editor) return emit("done", row);
  editing.value = row.id;
  draft.value = row.inputValue;
}

function submitOnEnter(event) {
  if (event.isComposing || event.target.tagName !== "INPUT") return;
  event.preventDefault();
  event.stopPropagation();
  event.currentTarget.requestSubmit();
}
</script>

<template>
  <UiWindow :title="title" :frame-class="exportData ? 'ui-history-window' : null">
    <HistoryExport v-if="exportData && rows.length" v-bind="exportData" :rows="entries" />
    <UiEmpty v-if="!rows.length" :text="t('common.status.noEntries')" />
    <UiField
      v-for="(row, i) in rows"
      :key="row.id ?? i"
      :name="row.dateLabel ?? row.date"
      :text="editable || editor ? null : row.value"
    >
      <UiAddForm
        v-if="editor && editing === row.id"
        v-model="draft"
        :input="editor.input"
        :submit="t('common.actions.save')"
        @keydown.enter.exact="submitOnEnter"
        @submit="value => run(() => editor.save(row, value))"
      />
      <template v-else-if="editable || editor">
        <span class="ui-field__label">{{ row.value }}</span>
        <UiButton
          kind="round"
          :title="`${editTitle} · ${row.value} · ${row.dateLabel ?? row.date}`"
          :disabled="busy"
          @click="edit(row)"
        >✎</UiButton>
      </template>
    </UiField>
  </UiWindow>
</template>
