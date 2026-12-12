<!-- The projects' list (block ui-projects): the title, ✦ New project, a tab per status with
     its count, then a card per project in file order: its cover, name, status, description,
     progress (none without tasks) and next task (the first open one of the first stage not
     complete), its box ticks it; a click elsewhere on the card opens the project -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { PendingTask } from "#/entities/task/index.js";
import { useProjectStore, Stage, openNewProject } from "#/entities/project/index.js";
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiProgress from "#/shared/ui/UiProgress/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiTabs from "#/shared/ui/UiTabs/index.vue";
import { openWindow } from "#/shared/ui/Window/index.ts";
import PromptsWindow from "../PromptsWindow/index.vue";
import { app, tasksApi } from "#/shared/host/index.js";
import { deferTick } from "#/features/complete-task/index.js";
import { FILTERS } from "../../lib/tabState.js";
import { coverUrl } from "../../lib/projects.js";
import ProjectStatus from "../ProjectStatus/index.vue";

const projectStore = useProjectStore();

const props = defineProps({ stageEntries: { type: Map, required: true } });
const projects = inject("projects");
const state = projects.state;
const label = s => tr(`planning.projects.status.${s}`);

// every project as its card shows it (read again when the tasks or projects change)
const all = computed(() => Array.from(projectStore.projects?.values() ?? [], p => {
  const entries = (p.stages ?? []).flatMap(s => new Stage(s).entries(props.stageEntries));
  const next = entries.find(e => !e.done);

  return {
    key: p.id, name: p.name, status: p.status, description: p.description, cover: coverUrl(p, app),
    done: entries.filter(e => e.done).length, total: entries.length,
    next: next && { t: next.t, text: next.t.text },
  };
}));
const shown = computed(() =>
  all.value.filter(p => state.filter === "all" || p.status === state.filter));
const tabs = computed(() => FILTERS.map(f => ({
  key: f,
  text: `${label(f)} · ${
    f === "all" ? all.value.length : all.value.filter(p => p.status === f).length}`,
})));
</script>

<template>
  <div class="ui-projects">
    <div class="ui-projects__header ui-row ui-between ui-wrap ui-gap-m">
      <div class="ui-row ui-wrap ui-gap-m">
        <h1 class="ui-projects__title">{{ tr("planning.projects.title") }}</h1>
        <UiButton kind="chip" @click="openNewProject()">
          {{ tr("planning.projects.newProject") }}
        </UiButton>
        <UiButton kind="chip" @click="openWindow(PromptsWindow)">
          {{ tr("planning.projects.prompts") }}
        </UiButton>
      </div>
      <UiTabs v-model="state.filter" :tabs="tabs" on-background />
    </div>
    <UiEmpty v-if="!all.length" on-background :text="tr('planning.projects.noProjects')" />
    <UiEmpty
      v-else-if="!shown.length"
      on-background
      :text="tr(`planning.projects.empty.${state.filter}`)"
    />
    <div class="ui-projects__grid">
      <UiCard
        v-for="p in shown"
        :key="p.key"
        :wings="false"
        class="ui-projects__card"
        :title="p.name"
        :cover="p.cover"
        :placeholder="tr('planning.projects.placeholder')"
        @click="projects.open(p.key, $event)"
      >
        <template #button>
          <ProjectStatus :status="p.status" />
        </template>
        <div v-if="p.description" class="ui-projects__description">{{ p.description }}</div>
        <UiProgress v-if="p.total" :value="p.done" :max="p.total" />
        <div v-if="p.next" class="ui-projects__next ui-row ui-gap-s" @click.stop>
          <PendingTask :task-key="p.next.t.sourceKey">
            <UiCheckbox :static="!tasksApi()" @tick="deferTick(p.next.t)" />
            <span class="ui-projects__next-text">{{ p.next.text }}</span>
          </PendingTask>
        </div>
      </UiCard>
    </div>
  </div>
</template>
