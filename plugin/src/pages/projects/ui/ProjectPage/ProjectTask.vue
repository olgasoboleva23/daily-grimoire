<!-- a task on a stage: its box (ticks it through the Tasks plugin; a done one: ✅, static), the
     calendar's TaskText, and on an open one ✏️ (the task window) and 📅 (a menu: today, tomorrow,
     a date from the row's hidden date field) -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { PendingTask } from "#/entities/task/index.js";
import { computed, ref } from "vue";
import { undoNotice } from "#/shared/ui/undoNotice.js";
import { Menu } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import { TaskText, TaskOperations } from "#/entities/task/index.js";
import { app, tasksApi } from "#/shared/host/index.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { addDays, todayYmd } from "#/shared/lib/dates.js";
import { editTask } from "#/features/edit-task/index.js";
import { deferTick } from "#/features/complete-task/index.js";

const settingsStore = useSettingsStore();

const props = defineProps({
  entry: { type: Object, required: true },   // stageTasks': { id, t, done }
});
const info = computed(() => props.entry.t.info(settingsStore, app));
const canTick = computed(() => !!tasksApi());
const picker = ref(null);

async function schedule(t, day) {
  undoNotice(`📅 ${day}`, t.text, await TaskOperations.schedule(t, day));
}

function dateMenu(e) {
  const t = props.entry.t, today = todayYmd();

  new Menu()
    .addItem(i => i.setTitle(tr("planning.projects.today")).onClick(() => schedule(t, today)))
    .addItem(i => i.setTitle(tr("planning.projects.tomorrow"))
      .onClick(() => schedule(t, addDays(today, 1))))
    .addItem(i => i.setTitle(tr("planning.projects.pickDate"))
      .onClick(() => picker.value.showPicker()))
    .showAtMouseEvent(e);
}
</script>

<template>
  <div
    class="ui-project__task ui-row ui-gap-s"
    :style="{ '--area': info.color ?? undefined }"
  >
    <PendingTask :task-key="entry.t.sourceKey">
      <UiCheckbox v-if="entry.done" mark="✅" static />
      <UiCheckbox v-else :static="!canTick" @tick="deferTick(entry.t)" />
      <span class="ui-project__task-text ui-grow"><TaskText :task="info" /></span>
      <template v-if="!entry.done">
        <UiButton :title="tr('common.actions.edit')" @click="editTask(entry.t)">
          <span class="ui-pencil">✏️</span>
        </UiButton>
        <UiButton :title="tr('planning.projects.toCalendar')" @click="dateMenu">📅</UiButton>
        <input
          ref="picker"
          type="date"
          class="ui-project__date"
          tabindex="-1"
          aria-hidden="true"
          @change="e => e.target.value && schedule(entry.t, e.target.value)"
        >
      </template>
    </PendingTask>
  </div>
</template>
