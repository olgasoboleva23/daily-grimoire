<!-- a stage's card: its number (01, 02…), name, done/total, ✓ when complete (then it starts
     folded; the fold is this card's own, not saved), ✏️ rename and 🗑️ delete (its tasks stay
     tasks), its task rows and + task (the New task window, then the id onto this stage) -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import { computed, ref } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { askValue, openWindow } from "#/shared/ui/Window/index.ts";
import { newTask } from "#/features/new-task/index.js";
import DeleteStageWindow from "../DeleteStageWindow/index.vue";
import { readStage, renameStage } from "#/entities/project/index.js";
import ProjectTask from "./ProjectTask.vue";

const props = defineProps({
  project: { type: Number, required: true },
  index: { type: Number, required: true },
  stage: { type: Object, required: true },   // { name, entries: stageTasks' }
});
const done = computed(() => props.stage.entries.filter(e => e.done).length);
const total = computed(() => props.stage.entries.length);
const complete = computed(() => total.value > 0 && done.value === total.value);
const folded = ref(complete.value);

// the stage as it was clicked: one that changed meanwhile is not renamed (renameStage)
async function rename() {
  const { project, stage: { id, name } } = props;
  const next = await askValue({
    title: tr("planning.projects.renameStage"), name: tr("common.fields.name"),
    value: name, required: true,
    submit: tr("common.actions.save") });

  if (next !== null) await renameStage(project, { id, name }, next);
}

// asked with the stage as it is on disk: one that moved or changed meanwhile is not deleted
async function remove() {
  const { project, stage: { id, name } } = props;
  const stage = await readStage(project, { id, name });

  if (stage) await openWindow(DeleteStageWindow, { project, stage });
}

async function addTask() {
  const { project, stage: { id, name } } = props;
  await newTask({ project, id, name });
}
</script>

<template>
  <UiCard
    :wings="false"
    :class="['ui-project__stage', { 'ui-project__stage--folded': folded }]"
  >
    <div class="ui-project__stage-head ui-row ui-gap-m">
      <span class="ui-project__stage-num">{{ String(index + 1).padStart(2, "0") }}</span>
      <span class="ui-project__stage-name ui-grow">{{ stage.name }}</span>
      <span class="ui-project__stage-count">{{ done }}/{{ total }}</span>
      <span v-if="complete" class="ui-project__stage-done">
        <UiIcon name="done" />
      </span>
      <UiButton :title="tr('planning.projects.rename')" @click="rename">
        <span class="ui-pencil">✏️</span>
      </UiButton>
      <UiButton :title="tr('planning.projects.deleteTooltip')" @click="remove">
        🗑️
      </UiButton>
      <UiButton
        kind="text"
        class="ui-project__fold"
        :title="folded ? tr('planning.projects.showTasks') : tr('planning.projects.hideTasks')"
        @click="folded = !folded"
      >{{ folded ? "⌄" : "⌃" }}</UiButton>
    </div>
    <template v-if="!folded">
      <ProjectTask v-for="e in stage.entries" :key="e.id" :entry="e" />
      <UiButton
        kind="text"
        class="ui-project__add"
        @click="addTask"
      >{{ tr("planning.projects.addTask") }}</UiButton>
    </template>
  </UiCard>
</template>
