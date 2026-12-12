<!-- Collects task fields for the native Tasks dialog or for a Pool item. -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import { Notice, Platform } from "obsidian";
import UiFieldLinks from "#/shared/ui/UiFieldLinks.vue";
import { openTaskWindow } from "./open.js";
import { pickExistingTask, taskName } from "../pickTask.js";
import { useTaskStore } from "../../model/store/task.js";
import { Task } from "../../model/task.js";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import { useSettingsStore } from "#/shared/config/index.js";
import * as contract from "../../contract/task.js";

const taskStore = useTaskStore();
const settingsStore = useSettingsStore();

const props = defineProps({
  taskId: { type: Number, default: null },
  preset: { type: Object, default: () => ({}) },
  isNew: { type: Boolean, default: false },
  isSubtask: Boolean,
  variants: { type: Boolean, default: true },
  stickers: { type: Array, default: () => [] },
});
const emit = defineEmits(["done"]);
const { variants: presetVariants, current_variant, ...initial } = props.preset;
const v = reactive({
  difficulty: null, area: null, daytime: null, sticker: null, ...initial,
  variantsText: (presetVariants ?? []).join("\n"), current_variant: current_variant ?? null,
});
const hasName = "name" in initial;
const ready = computed(() => (!props.isNew || contract.hasRequiredFields(v))
  && (!props.isSubtask || !!v.name?.trim()));
const childOnly = computed(() => props.isSubtask || (props.taskId && !v.subtasks?.length
  && [...taskStore.records.values()].some(r => r.subtasks?.includes(props.taskId))));
const difficulties = settingsStore.difficulties
  .map(d => ({ label: `${d.label} (${d.xp} XP)`, value: d.key }));
const areas = settingsStore.areas.map(a => ({ label: a.label, value: a.key }));
const times = [
  { label: "—", value: null },
  { label: tr("planning.tasks.daytimeMorning"), value: "morning" },
  { label: tr("planning.tasks.daytimeEvening"), value: "evening" },
];
const stickers = [
  { label: "—", value: null },
  ...props.stickers.map(({ name, url }) => ({ label: name, value: name, img: url })),
];
const names = computed(() => contract.variantNames(v.variantsText));
const nextChoices = computed(() => [
  { label: tr("planning.tasks.firstVariant"), value: null },
  ...names.value.map(name => ({ label: name, value: name })),
]);

const subtasks = computed({
  get: () => v.subtasks ?? [],
  set: ids => { v.subtasks = ids; },
});
const drafts = reactive(new Map());
const label = id => drafts.get(id)?.name ?? taskName(id);

async function createSubtask(name) {
  const draft = await openTaskWindow({ isSubtask: true, isNew: true, preset: { name } });

  if (!draft) return null;
  const keyName = Task.nameKey(draft.name);

  if (subtasks.value.some(id => Task.nameKey(label(id)) === keyName)) {
    new Notice(tr("planning.tasks.subtaskAdded"));
    return null;
  }

  drafts.set(keyName, draft);
  return keyName;
}

const pickSubtask = selected => pickExistingTask(id => !selected.includes(id)
  && !taskStore.records.get(id)?.subtasks?.length
  && !Task.contains(id, props.taskId, key => taskStore.records.get(key)), undefined, createSubtask);

function submit() {
  const { current_variant, ...picks } = v;

  delete picks.variantsText;
  if (picks.subtasks) picks.subtasks = picks.subtasks.map(id => drafts.get(id) ?? id);
  if (!props.variants) return emit("done", picks);
  const next = names.value.length ? current_variant ?? names.value[0] : null;
  const checked = contract.variants(names.value, next);

  if (!checked.valid) return void new Notice(checked.problem);
  emit("done", { ...picks, variants: names.value, current_variant: next });
}
</script>

<template>
  <UiWindow
    :title="isSubtask
      ? tr('planning.tasks.newSubtask')
      : isNew ? tr('planning.tasks.newTask') : tr('planning.tasks.editTask')"
    :submit="isSubtask
      ? tr('common.actions.add')
      : hasName && !isNew ? tr('common.actions.save') : tr('planning.tasks.next')"
    :ready="ready"
    @submit="submit"
  >
    <UiField v-if="hasName" :name="tr('common.fields.name')">
      <UiFieldText v-model="v.name" :placeholder="tr('planning.tasks.namePlaceholder')" />
    </UiField>
    <UiField
      :name="tr('common.fields.difficulty')"
      :text="subtasks.length ? tr('planning.tasks.noXp') : null"
      :description="subtasks.length ? tr('planning.tasks.subtaskXp') : null"
    >
      <UiFieldChoice v-model="v.difficulty" :choices="difficulties" />
    </UiField>
    <UiField v-if="!subtasks.length" :name="tr('common.fields.area')">
      <UiFieldChoice v-model="v.area" :choices="areas" />
    </UiField>
    <UiField :name="tr('planning.tasks.timeOfDay')">
      <UiFieldChoice v-model="v.daytime" :choices="times" />
    </UiField>
    <UiField
      v-if="childOnly"
      :name="tr('planning.tasks.subtasks')"
      :text="tr('planning.tasks.noNestedSubtasks')"
    />
    <UiFieldLinks
      v-else
      v-model="subtasks"
      :name="tr('planning.tasks.subtasks')"
      :description="tr('planning.tasks.subtaskHint')"
      :label="label"
      :pick="pickSubtask"
    />
    <UiField :name="tr('planning.tasks.sticker')">
      <UiFieldChoice
        v-model="v.sticker"
        :choices="stickers"
        :preview-images="!Platform.isMobile"
      />
    </UiField>
    <template v-if="variants">
      <UiField :name="tr('planning.tasks.variants')">
        <UiFieldText
          v-model="v.variantsText"
          type="lines"
          :placeholder="tr('planning.tasks.variantsHint')"
        />
      </UiField>
      <UiField :name="tr('planning.tasks.nextVariant')">
        <UiFieldChoice v-model="v.current_variant" :choices="nextChoices" />
      </UiField>
    </template>
    <UiField
      v-if="!isSubtask"
      :name="isNew ? tr('planning.tasks.toPool') : tr('planning.tasks.showInPool')"
      :description="isNew ? tr('planning.tasks.newPoolHint')
        : tr('planning.tasks.addPoolHint')"
      toggle
    >
      <input
        v-model="v.pool"
        type="checkbox"
        :aria-label="isNew ? tr('planning.tasks.toPool') : tr('planning.tasks.showInPool')"
      >
    </UiField>
  </UiWindow>
</template>
