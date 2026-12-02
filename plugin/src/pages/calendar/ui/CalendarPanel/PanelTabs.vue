<script setup>
import { Platform } from "obsidian";
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiTabs from "#/shared/ui/UiTabs/index.vue";
import UiFoldablePanel from "#/shared/ui/UiFoldablePanel/index.vue";

const props = defineProps({
  lists: { type: Object, required: true }, projects: { type: Array, required: true },
});
const view = inject("calendar"), state = view.state;
const tabs = computed(() => [
  { key: "tasks", text: `Задачи · ${props.lists.all.length}` },
  { key: "projects", text: `Проекты · ${props.projects.reduce((n, p) => n + p.open, 0)}` },
]);
const pills = { all: "Все задачи", nodate: "Без даты", ahead: "Впереди", pool: "Pool" };
const statuses = { active: "Активные", paused: "На паузе", archived: "Архивные" };
const recurrences = { any: "Любые", regular: "Регулярные", once: "Разовые" };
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
      aria-label="Список задач"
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
      v-bind="Platform.isMobile ? { title: 'Фильтры · ' + summary } : {}"
    >
      <div class="ui-row ui-wrap ui-gap-m">
        <label>Статус
          <select v-model="state.taskStatus" class="dropdown">
            <option v-for="(label, key) in statuses" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>Повторение
          <select v-model="state.recurrence" class="dropdown">
            <option v-for="(label, key) in recurrences" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>Сфера
          <select v-model="state.taskArea" class="dropdown">
            <option :value="null">Все сферы</option>
            <option v-for="a in areas" :key="a.key" :value="a.key">{{ a.label }}</option>
          </select>
        </label>
      </div>
    </component>
  </div>
</template>
