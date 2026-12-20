<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, inject, provide, reactive, watch } from "vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import PanelTabs from "./PanelTabs.vue";
import GroupCard from "./GroupCard.vue";
import PanelTask from "./PanelTask.vue";
import AheadTab from "./AheadTab.vue";
import ProjectsTab from "./ProjectsTab.vue";
import { useTaskStore } from "#/entities/task/index.js";
import { Stage, useProjectStore } from "#/entities/project/index.js";
import { SHOWN, panelProjects } from "../../lib/calendar.js";

const taskStore = useTaskStore();
const projectStore = useProjectStore();

const view = inject("calendar"), state = view.state;
const model = computed(() => view.ctx.everything ?? view.ctx.model);
const lists = computed(() => model.value.panelLists(state, taskStore.archived));
const projects = computed(() => {
  const archived = state.taskStatus === "archived";
  const source = archived ? taskStore.archived
    : [...Stage.index(taskStore.occurrences, taskStore.catalog).values()]
      .filter(entry => !entry.done).map(({ t }) => t.task ?? t);
  const tasks = source.filter(t => model.value.matchesPanelFilters(t, state));

  return panelProjects(projectStore.projects ?? [], tasks);
});
const food = computed(() => {
  const tasks = state.taskStatus === "archived" ? taskStore.archived : taskStore.catalog;

  return tasks.filter(task => taskStore.foodIds.has(task.id)
    && model.value.matchesPanelFilters(task, state));
});
const tasks = computed(() => state.tab === "food" ? food.value : lists.value[state.taskList]);
const limited = computed(() => state.tab === "tasks" && state.taskList === "nodate"
  && tasks.value.length > SHOWN);
const groups = computed(() => {
  const items = limited.value && !state.backlogOpen ? tasks.value.slice(0, SHOWN) : tasks.value;

  return view.ctx.areas.group(items, t => t);
});
const meta = t => {
  if (t.isPool) return model.value.poolMeta(t);
  if (t.isRecurring || t.isArchived) return "";
  return t.plan ? `📅 ${t.plan.date}` : model.value.backlogMeta(t);
};

const flipped = reactive(new Set());
watch(() => view.ctx, () => flipped.clear());
provide("flipped", flipped);
watch(() => view.ctx.settingsStore.areas, areas => {
  if (state.taskArea && !areas.some(a => a.key === state.taskArea)) state.taskArea = null;
}, { immediate: true });
</script>

<template>
  <div class="ui-cal__backlog ui-board-backlog" data-part="panel">
    <PanelTabs :lists="lists" :projects="projects" :food-count="food.length" />
    <div class="ui-cal__backlog-grid">
      <ProjectsTab v-if="state.tab === 'projects'" :projects="projects" />
      <UiEmpty v-else-if="!tasks.length" :text="tr('planning.calendar.noTasks')" />
      <AheadTab v-else-if="state.tab === 'tasks' && state.taskList === 'ahead'" :items="tasks" />
      <template v-else>
        <GroupCard
          v-for="g in groups"
          :key="g.key"
          :title="g.title"
          :fold-count="g.cards.length"
        >
          <PanelTask
            v-for="t in g.cards"
            :key="t.sourceKey"
            :task="t"
            :meta="meta(t)"
          />
        </GroupCard>
      </template>
    </div>
    <button
      v-if="state.tab === 'tasks' && limited"
      class="ui-cal__more"
      @click="state.backlogOpen = !state.backlogOpen"
    >{{ state.backlogOpen ? tr("planning.calendar.showLess")
      : tr("planning.calendar.showAll", { count: tasks.length }) }}</button>
  </div>
</template>
