<!-- Desktop month cells and the clickable destinations for either calendar view. -->
<script setup>
import { inject, onMounted, ref, watch } from "vue";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { SOUNDS } from "#/shared/config/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import DayFill from "../DayFill.vue";

defineProps({ weekdays: { type: Array, required: true }, cells: { type: Array, required: true } });
defineEmits(["pick"]);
const view = inject("calendar");
const movingTask = inject("movingTask"), cancelButton = ref(null);
const grid = ref(null);
const cancel = () => { movingTask.value = null; };

function showDestinations() {
  const button = cancelButton.value?.$el;

  if (!button) return;
  button.focus({ preventScroll: true });
  const page = button.closest(".ui-view__page");

  if (!page) return;
  page.scrollTop = 0;
  // An expanded Missed list can put the dates below even the first screen.
  const firstDay = grid.value.querySelector("[data-day]");

  if (firstDay && firstDay.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom)
    button.parentElement.scrollIntoView({ block: "start" });
}

onMounted(showDestinations);
watch(movingTask, showDestinations, { flush: "post" });

function place(day, done) {
  if (!movingTask.value) return;
  const task = view.task(movingTask.value.key);

  cancel();
  if (!task) return;
  if (view.ctx.view === "week") {
    const sound = done ? "snd_pickup_gem01.wav" : "snd_scroll_menu.wav";
    void new AudioEngine(`${SOUNDS}/${sound}`).play({ gain: 0.25 });
  }

  return view.actions.place(task, day, done);
}
</script>

<template>
  <div v-if="movingTask" class="ui-row ui-gap-l">
    <span role="status">
      {{ movingTask.text }} · Выбери день: 📅 запланировать, ✓ отметить выполненной
    </span>
    <UiButton ref="cancelButton" kind="chip" @click="cancel">Отмена</UiButton>
  </div>
  <div
    ref="grid"
    class="ui-cal__month"
    :class="{ 'ui-cal__month--moving': movingTask }"
    data-part="grid"
  >
    <div v-for="w in weekdays" :key="w" class="ui-cal__weekday ui-text-center">{{ w }}</div>
    <div
      v-for="c in cells"
      :key="c.d"
      :class="['ui-cal__cell', {
        'ui-cal__cell--today': c.today,
        'ui-cal__cell--picked': c.picked,
        'ui-cal__cell--outside': c.outside,
      }]"
      :data-day="c.d"
      @click="!movingTask && $emit('pick', $event, c.d)"
    >
      <div class="ui-cal__num">{{ c.num }}</div>
      <div v-if="movingTask" class="ui-cal__zones">
        <UiButton
          v-if="c.d <= view.ctx.today"
          kind="text"
          class="ui-cal__zone ui-grow"
          :title="`Выполнено · ${c.d}`"
          @click.stop="place(c.d, true)"
        >✓</UiButton>
        <UiButton
          kind="text"
          class="ui-cal__zone ui-grow"
          :title="`Запланировать · ${c.d}`"
          @click.stop="place(c.d, false)"
        >📅</UiButton>
      </div>
      <DayFill v-else :day="c.d" compact />
    </div>
  </div>
</template>
