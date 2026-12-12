<!-- the project's journal on its page: 🕒 and the number of entries (opens the journal window),
     the last entry in one line, and the two prompts to copy for a chat with an AI: 🚀 Start (the
     interviewer, with the project's context and the task asked for first) and 📝 Final (the
     archivist's summary) -->
<script setup>
import { t as tr, d } from "#/shared/i18n/index.js";
import { useNoteStore } from "../../model/store/journal.js";
import { useProjectStore } from "#/entities/project/index.js";
import { computed } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { askValue } from "#/shared/ui/Window/index.ts";
import { copyFinalPrompt, copyStartPrompt } from "../prompt.js";
import { journalOf } from "../../lib/projects.js";
import { useTaskStore } from "#/entities/task/index.js";
import { openJournal } from "../JournalWindow/open.js";

const noteStore = useNoteStore();
const projectStore = useProjectStore();
const taskStore = useTaskStore();

const props = defineProps({ project: { type: Number, required: true } });
const entries = computed(() => journalOf(props.project, {
  projects: projectStore.projects, notes: noteStore.notes, tasks: taskStore.records,
}));
const last = computed(() => entries.value[0]);
const day = at => d(new Date(at), { day: "numeric", month: "short" });

async function start() {
  const task = await askValue({
    title: tr("planning.projects.start"), name: tr("planning.projects.sessionTask"),
    submit: tr("common.actions.copy"),
  });

  if (task !== null) await copyStartPrompt(props.project, task);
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
      <UiButton kind="chip" @click="start">{{ tr("planning.projects.startPrompt") }}</UiButton>
      <UiButton kind="chip" @click="copyFinalPrompt()">
        {{ tr("planning.projects.finalPrompt") }}
      </UiButton>
    </div>
  </UiCard>
</template>
