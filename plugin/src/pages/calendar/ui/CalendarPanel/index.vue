<!-- The bottom panel: No date | Ahead | Regulars | Pool | Projects, one card per area (Ahead: per
     month, Projects: per project);
     a drop here takes the date off. Only it shows the tab and the backlog's cut, so switching them
     redraws only it -->
<script setup>
import { computed, inject, provide, reactive, watch } from "vue";
import PanelTabs from "./PanelTabs.vue";
import NoDateTab from "./NoDateTab.vue";
import AheadTab from "./AheadTab.vue";
import ProjectsTab from "./ProjectsTab.vue";
import PoolTab from "./PoolTab.vue";
import RegularsTab from "./RegularsTab.vue";
import { taskStore } from "#/entities/task/index.js";
import { projectStore } from "#/entities/project/index.js";
import { SHOWN, openProjects } from "../../lib/calendar.js";
import { useDropZone } from "../drag.js";

const view = inject("calendar");
const state = view.state;
const projects = computed(() => openProjects(projectStore.projects ?? [], taskStore.tasks));
const zone = useDropZone(view);   // a drop here: no date

// Regulars' ⏸ / ▶ shown at once, until the new data comes: here, so a tab switch meanwhile keeps it
const flipped = reactive(new Set());
watch(() => view.ctx, () => flipped.clear());
provide("flipped", flipped);

// No date's "show all N" / "show less", under its cards
const more = computed(() => {
  const n = view.ctx.model.backlog.length;

  if (state.tab !== "nodate" || n <= SHOWN) return null;
  return state.backlogOpen ? "show less" : `show all ${n}`;
});

const toggleMore = () => { state.backlogOpen = !state.backlogOpen; };
</script>

<template>
  <div
    :class="['ui-cal__backlog ui-board-backlog', { 'ui-cal__backlog--over': zone.over }]"
    data-part="panel"
    @dragover="zone.enter"
    @dragleave="zone.leave"
    @drop="zone.drop"
  >
    <PanelTabs :projects="projects" />
    <div class="ui-cal__backlog-grid">
      <NoDateTab v-if="state.tab === 'nodate'" />
      <AheadTab v-else-if="state.tab === 'ahead'" />
      <PoolTab v-else-if="state.tab === 'pool'" />
      <ProjectsTab v-else-if="state.tab === 'projects'" :projects="projects" />
      <RegularsTab v-else />
    </div>
    <button v-if="more" class="ui-cal__more" @click="toggleMore">{{ more }}</button>
  </div>
</template>
