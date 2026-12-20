<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { Platform } from "obsidian";
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiTabs from "#/shared/ui/UiTabs/index.vue";
import UiFoldablePanel from "#/shared/ui/UiFoldablePanel/index.vue";

const props = defineProps({
  foodCount: { type: Number, required: true },
  lists: { type: Object, required: true }, projects: { type: Array, required: true },
});
const view = inject("calendar"), state = view.state;
const tabs = computed(() => [
  { key: "tasks", text: tr("planning.calendar.tasksCount", { count: props.lists.all.length }) },
  { key: "projects", text: tr("planning.calendar.projectsCount", {
    count: props.projects.reduce((n, p) => n + p.open, 0),
  }) },
  { key: "food", text: tr("food.plan.foodTasks") + " · " + props.foodCount },
]);
const pills = {
  all: tr("planning.calendar.allTasks"),
  nodate: tr("planning.calendar.withoutDate"),
  ahead: tr("planning.calendar.ahead"),
  pool: tr("planning.calendar.pool"),
};
const statuses = {
  active: tr("planning.calendar.active"),
  paused: tr("planning.calendar.paused"),
  archived: tr("planning.calendar.archived"),
};
const recurrences = {
  any: tr("planning.calendar.anyRecurrence"),
  regular: tr("planning.calendar.regular"),
  once: tr("planning.calendar.once"),
};
const areas = computed(() => view.ctx.settingsStore.areas);
const summary = computed(() => [
  statuses[state.taskStatus],
  state.recurrence !== "any" && recurrences[state.recurrence],
  areas.value.find(a => a.key === state.taskArea)?.label,
].filter(Boolean).join(" · "));
</script>

<template>
  <div class="ui-col ui-gap-m">
    <UiTabs v-model="state.tab" :tabs="tabs" />
    <div
      v-if="state.tab === 'tasks'"
      class="ui-row ui-wrap ui-gap-s"
      :aria-label="tr('planning.calendar.taskList')"
      role="group"
    >
      <UiButton
        v-for="(label, key) in pills"
        :key="key"
        kind="toggle"
        :on="state.taskList === key"
        :aria-pressed="state.taskList === key"
        @click="state.taskList = key"
      >{{ label }} · {{ lists[key].length }}</UiButton>
    </div>
    <component
      :is="Platform.isMobile ? UiFoldablePanel : 'div'"
      v-bind="Platform.isMobile ? { title: tr('planning.calendar.filters', { summary }) } : {}"
    >
      <div class="ui-row ui-wrap ui-gap-m">
        <label>{{ tr("common.fields.status") }}
          <select v-model="state.taskStatus" class="dropdown">
            <option v-for="(label, key) in statuses" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>{{ tr("planning.calendar.recurrence") }}
          <select v-model="state.recurrence" class="dropdown">
            <option v-for="(label, key) in recurrences" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>{{ tr("common.fields.area") }}
          <select v-model="state.taskArea" class="dropdown">
            <option :value="null">{{ tr("planning.calendar.allAreas") }}</option>
            <option v-for="a in areas" :key="a.key" :value="a.key">{{ a.label }}</option>
          </select>
        </label>
      </div>
    </component>
  </div>
</template>
