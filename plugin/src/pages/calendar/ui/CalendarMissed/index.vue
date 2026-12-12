<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../../lib/calendarDate.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import { Platform } from "obsidian";
import TaskMenu from "../TaskMenu.vue";
import TaskAction from "../TaskAction.vue";
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiFoldablePanel from "#/shared/ui/UiFoldablePanel/index.vue";
import { TaskText, PendingTask, pendingTasks, deferTaskAction } from "#/entities/task/index.js";
import TaskButtons from "../TaskButtons.vue";
import { useDragSource } from "../drag.js";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { SOUNDS } from "#/shared/config/index.js";

const view = inject("calendar");
const ctx = computed(() => view.ctx);
const doneSound = new AudioEngine(`${SOUNDS}/snd_pickup_gem02.wav`);
const rows = computed(() => {
  const { days, today, model: { missed }, TASKS } = ctx.value;

  if (!days.includes(today)) return [];
  return missed.map(t => {
    const task = view.info(t), day = t.date;

    return {
      t, task, day, shortDay: calendarDate(day, { day: "numeric", month: "short" }),
      drag: useDragSource(view, () => task.key),
      repeats: t.isRecurring ? "🔁 " : "", done: !!TASKS,
    };

  });
});

function doneOnItsDay(r) {
  const t = view.task(r.task.key);

  if (!t) return;
  const label = tr("planning.calendar.completeOnNotice", { name: t.text, date: r.shortDay });

  deferTaskAction(r.task.key, label, () => {
    doneSound.play({ gain: 0.25 });
    return view.actions.doneOnItsDay(t);
  });
}
</script>

<template>
  <UiFoldablePanel
    v-if="rows.length"
    class="ui-missed"
    data-part="missed"
    :title="tr('planning.calendar.missed')"
    :count="rows.length"
  >
    <div
      v-for="r in rows"
      :key="r.task.key"
      class="ui-missed__row ui-row ui-gap-s"
      :style="{ '--area': r.task.color ?? undefined }"
      :data-area="r.task.area ?? undefined"
      :draggable="!Platform.isMobile && !pendingTasks.has(r.task.key)"
      @dragstart="r.drag.start($event, true)"
      @dragend="r.drag.end"
    >
      <PendingTask :task-key="r.task.key">
        <TaskAction
          v-if="Platform.isMobile && r.done"
          :title="tr('planning.calendar.doneOn', { date: calendarDate(r.day) })"
          :label="tr('common.status.done')"
          class="ui-task__primary"
          check
          @run="doneOnItsDay(r)"
        />
        <span class="ui-missed__text ui-grow ui-task__content">
          {{ r.repeats }}<TaskText :task="r.task" />
        </span>
        <em class="ui-missed__date">{{ r.shortDay }}</em>
        <UiButton
          v-if="!Platform.isMobile && r.done"
          :title="tr('planning.calendar.doneOn', { date: calendarDate(r.day) })"
          tip="pink"
          @click="doneOnItsDay(r)"
        ><UiIcon name="done" /></UiButton>
        <TaskMenu :task="r.task">
          <TaskButtons :task="r.task" :can-pause="r.task.canPause" />
        </TaskMenu>
      </PendingTask>
    </div>
  </UiFoldablePanel>
</template>
