<!-- Project journal and the compass with the project's Start and Final templates. -->
<script setup>
import { t as tr, d } from "#/shared/i18n/index.js";
import { useNoteStore } from "../../model/store/journal.js";
import { useProjectStore } from "#/entities/project/index.js";
import { computed } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { CompassButton, openCompass } from "#/features/compass/index.js";
import { journalOf } from "../../lib/projects.js";
import { useTaskStore } from "#/entities/task/index.js";
import { openJournal } from "../JournalWindow/open.js";

const noteStore = useNoteStore();
const projectStore = useProjectStore();
const taskStore = useTaskStore();

const props = defineProps({
  project: { type: Number, required: true },
  stages: { type: Array, required: true },
});
const entries = computed(() => journalOf(props.project, {
  projects: projectStore.projects, notes: noteStore.notes, tasks: taskStore.records,
}));
const last = computed(() => entries.value[0]);
const day = at => d(new Date(at), { day: "numeric", month: "short" });

function compass(tab) {
  const project = projectStore.projects?.get(props.project);

  if (!project) return;
  const stages = props.stages.map(stage => [stage.name, ...stage.entries.map(
    ({ done, t }) => `${done ? "✓" : "–"} ${t.text}`)].join("\n")).join("\n");

  openCompass({ project, entries: entries.value, stages, tab });
}
</script>

<template>
  <UiCard :wings="false" class="ui-project__journal" :title="tr('planning.projects.journal')">
    <template #button>
      <UiButton
        kind="chip"
        class="ui-project__journal-open"
        :title="tr('planning.projects.openJournal')"
        @click="openJournal(project)"
      >🕒 {{ entries.length }}</UiButton>
    </template>
    <div
      v-if="last"
      class="ui-project__journal-last"
      dir="auto"
      @click="openJournal(project)"
    >{{ day(last.at) }} · {{ last.heading }}</div>
    <div class="ui-row ui-wrap ui-gap-s">
      <CompassButton @click="compass('start')" />
      <UiButton kind="chip" @click="compass('start')">
        {{ tr("planning.projects.startPrompt") }}
      </UiButton>
      <UiButton kind="chip" @click="compass('final')">
        {{ tr("planning.projects.finalPrompt") }}
      </UiButton>
    </div>
  </UiCard>
</template>
