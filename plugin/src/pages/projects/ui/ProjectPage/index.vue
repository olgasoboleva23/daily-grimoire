<!-- A project's page (block ui-project): ← Projects, the header card (cover, name, the status
     pill: a menu of the statuses, description, progress) over two columns: the stages (+ stage
     adds one) | the Journal (ProjectJournal), Links (+ link, × removes), Result and Notes,
     each with Edit (a one-field window). One column on the phone -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import {
  useProjectStore, Stage, openEditProject, addStage, saveProject, removeLink,
} from "#/entities/project/index.js";
import { computed, inject, ref } from "vue";
import { Menu } from "obsidian";
import UiAddForm from "#/shared/ui/UiAddForm/index.vue";
import UiProgress from "#/shared/ui/UiProgress/index.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { askValue, openWindow } from "#/shared/ui/Window/index.ts";
import LinkWindow from "../LinkWindow/index.vue";
import { app } from "#/shared/host/index.js";
import { confirmDeleteProject } from "../confirmDeleteProject.js";
import { FILTERS } from "../../lib/tabState.js";
import { coverUrl } from "../../lib/projects.js";
import ProjectStatus from "../ProjectStatus/index.vue";
import ProjectJournal from "./ProjectJournal.vue";
import ProjectStage from "./ProjectStage.vue";

const projectStore = useProjectStore();

const props = defineProps({ stageEntries: { type: Map, required: true } });
const projects = inject("projects");
const state = projects.state;
const label = s => tr(`planning.projects.status.${s}`);
const SIDE = [
  { key: "result", name: tr("planning.projects.result") },
  { key: "notes", name: tr("common.fields.notes") },
];

// the project and its stages' tasks (read again when the tasks or projects change)
const page = computed(() => {
  const p = projectStore.projects?.get(state.open);

  if (!p) return null;
  const stages = (p.stages ?? [])
    .map(s => ({ id: s.id, name: s.name, entries: new Stage(s).entries(props.stageEntries) }));
  const entries = stages.flatMap(s => s.entries);

  return {
    key: p.id, p, cover: coverUrl(p, app), stages,
    done: entries.filter(e => e.done).length, total: entries.length,
  };
});
const stageName = ref("");

function statusMenu(e) {
  const menu = new Menu();

  for (const s of FILTERS.slice(1)) {
    menu.addItem(i => i.setTitle(label(s)).setChecked(page.value.p.status === s)
      .onClick(() => saveProject(page.value.key, { status: s })));
  }

  menu.showAtMouseEvent(e);
}

async function edit({ key: field, name }) {
  const project = page.value.p;  // keep the original text while the editor is open
  const text = await askValue({ title: `✦ ${name}`, name, type: "lines",
    value: project[field] ?? "", submit: tr("common.actions.save") });

  if (text !== null)
    await saveProject(project.id, { [field]: text }, field === "notes" ? project : undefined);
}

const newLink = () => openWindow(LinkWindow, { project: page.value.key });

async function newStage(name) {
  if (!name.trim()) return;
  await addStage(page.value.key, name.trim());
  stageName.value = "";
}

async function remove() {
  const key = page.value.key;

  if (await confirmDeleteProject(key) && state.open === key) projects.open(null);
}
</script>

<template>
  <div v-if="page" class="ui-project">
    <UiButton kind="chip" class="ui-project__back" @click="projects.open(null, $event)">
      ← {{ tr("app.pages.projects") }}
    </UiButton>
    <UiCard
      :wings="false"
      class="ui-project__header"
      :title="page.p.name"
      :cover="page.cover"
      :placeholder="tr('planning.projects.placeholder')"
    >
      <template #button>
        <UiButton
          kind="text"
          class="ui-project__status"
          :title="tr('common.fields.status')"
          @click="statusMenu"
        >
          <ProjectStatus :status="page.p.status" />
        </UiButton>
      </template>
      <span
        class="ui-project__visibility"
        :class="{ 'ui-project__visibility--hidden': page.p.showInCalendar === false }"
      >
        <span aria-hidden="true">📅</span>
        {{ page.p.showInCalendar === false
          ? tr("planning.projects.hiddenFromCalendar")
          : tr("planning.projects.inCalendar") }}
      </span>
      <div v-if="page.p.description" class="ui-project__description">{{
        page.p.description }}</div>
      <UiProgress v-if="page.total" :value="page.done" :max="page.total" />
      <div class="ui-row ui-gap-s">
        <UiButton kind="chip" @click="openEditProject(page.key)">
          {{ tr("planning.projects.editProject") }}
        </UiButton>
        <UiButton kind="chip" @click="remove">{{ tr("planning.projects.deleteProject") }}</UiButton>
      </div>
    </UiCard>
    <div class="ui-project__body">
      <div class="ui-col ui-gap-l">
        <ProjectStage
          v-for="(s, i) in page.stages"
          :key="s.id"
          :project="page.key"
          :index="i"
          :stage="s"
        />
        <UiAddForm
          v-model="stageName"
          :input="{ placeholder: tr('planning.projects.newStage') }"
          :submit="tr('planning.projects.addStage')"
          on-background
          @submit="newStage"
        />
      </div>
      <div class="ui-col ui-gap-l">
        <ProjectJournal :project="page.key" :stages="page.stages" />
        <UiCard :wings="false" class="ui-project__links" :title="tr('planning.projects.links')">
          <div
            v-for="l in page.p.links ?? []"
            :key="l.id"
            class="ui-project__link ui-row ui-gap-s"
          >
            <a
              class="ui-project__link-a ui-grow"
              :href="l.url"
              target="_blank"
              rel="noopener"
            >{{ l.title }}</a>
            <UiButton
              :title="tr('common.actions.remove')"
              @click="removeLink(page.key, l)"
            >×</UiButton>
          </div>
          <div class="ui-row ui-gap-s">
            <UiButton kind="chip" class="ui-project__edit" @click="newLink">
              {{ tr("planning.projects.addLink") }}
            </UiButton>
          </div>
        </UiCard>
        <UiCard
          v-for="f in SIDE"
          :key="f.key"
          :wings="false"
          :class="`ui-project__${f.key}`"
          :title="f.name"
        >
          <div class="ui-project__text">{{ page.p[f.key] }}</div>
          <div class="ui-row ui-gap-s">
            <UiButton kind="chip" class="ui-project__edit" @click="edit(f)">
              {{ tr("common.actions.edit") }}
            </UiButton>
          </div>
        </UiCard>
      </div>
    </div>
  </div>
</template>
