<script setup>
import { Platform } from "obsidian";
import TaskMenu from "../TaskMenu.vue";
import TaskAction from "../TaskAction.vue";
import { computed, inject, reactive, ref, watch } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { TaskText } from "#/entities/task/index.js";
import TaskButtons from "../TaskButtons.vue";
import { dm } from "#/shared/lib/dates.js";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { ASSETS, SOUNDS } from "#/shared/config/index.js";
import { useDragSource } from "../drag.js";

const view = inject("calendar");
const ctx = computed(() => view.ctx);
const open = ref(Platform.isMobile);
const sounds = {
  done: new AudioEngine(`${SOUNDS}/snd_pickup_gem02.wav`),
  today: new AudioEngine(`${ASSETS}/star.wav`),
};
const gone = reactive(new Set());   // rows taken off until the new data comes
watch(ctx, () => gone.clear());
const rows = computed(() => {
  const { days, today, model: { missed }, TASKS } = ctx.value;

  if (!days.includes(today)) return [];
  return missed.map(t => {
    const task = view.info(t), day = t.date, key = () => task.key;

    return {
      t, task, day, shortDay: dm(day),
      repeats: t.isRecurring ? "🔁 " : "", done: !!TASKS,
      drag: useDragSource(view, key),
    };

  }).filter(r => !gone.has(r.task.key));
});

function act(r, sound, write) {
  const t = view.task(r.task.key);

  if (!t) return;
  gone.add(r.task.key);
  sound.play({ gain: 0.25 });
  return write(t);
}

const doneOnItsDay = r => act(r, sounds.done, t => view.actions.doneOnItsDay(t));
const toToday = r => act(r, sounds.today, t => view.actions.toToday(t));
</script>

<template>
  <div v-if="rows.length" class="ui-missed" data-part="missed">
    <div v-if="Platform.isMobile" class="ui-missed__head">Missed?</div>
    <div v-else class="ui-missed__head">
      <UiButton kind="text" :aria-expanded="open" @click="open = !open">
        Missed? · {{ rows.length }} {{ open ? "▾" : "▸" }}
      </UiButton>
    </div>
    <template v-if="open">
      <div
        v-for="r in rows"
        :key="r.task.key"
        class="ui-missed__row ui-row ui-gap-s"
        :style="{ '--area': r.task.color ?? undefined }"
        :data-area="r.task.area ?? undefined"
        :draggable="!Platform.isMobile"
        @dragstart="r.drag.start"
        @dragend="r.drag.end"
      >
        <TaskAction
          v-if="Platform.isMobile && r.done"
          :title="`done on ${r.day}`"
          label="Done"
          class="ui-task__primary"
          check
          @run="doneOnItsDay(r)"
        />
        <span class="ui-missed__text ui-grow ui-task__content">
          {{ r.repeats }}<TaskText :task="r.task" />
        </span>
        <em class="ui-missed__date">{{ r.shortDay }}</em>
        <TaskMenu>
          <TaskButtons :task="r.task" @gone="gone.add(r.task.key)" />
          <TaskAction
            v-if="Platform.isMobile"
            title="move to today"
            label="To today"
            class="ui-task__btns-today"
            @run="toToday(r)"
          >☀️</TaskAction>
        </TaskMenu>
        <template v-if="!Platform.isMobile">
          <UiButton
            v-if="r.done"
            :title="`done on ${r.day}`"
            tip="pink"
            @click="doneOnItsDay(r)"
          >✓</UiButton>
          <UiButton title="move to today" tip="pink" @click="toToday(r)">☀️</UiButton>
        </template>
      </div>
    </template>
  </div>
</template>
