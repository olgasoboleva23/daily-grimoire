<!-- the month on the desktop: weekday names, then a cell per day with its tasks;
     @pick(event, day): a click on a cell -->
<script setup>
import { inject, onDeactivated, onUnmounted, ref, watch } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import DayFill from "../DayFill.vue";

defineProps({ weekdays: { type: Array, required: true }, cells: { type: Array, required: true } });
defineEmits(["pick"]);
const view = inject("calendar");
const monthMove = inject("monthMove"), cancelButton = ref(null);
const cancel = () => { monthMove.value = null; };

onDeactivated(cancel);
onUnmounted(cancel);
watch(monthMove, task => { if (task) cancelButton.value?.$el.focus(); }, { flush: "post" });

function place(day, done) {
  if (!monthMove.value) return;
  const task = view.task(monthMove.value.key);

  cancel();
  if (task) return view.actions.place(task, day, done);
}
</script>

<template>
  <div v-if="monthMove" class="ui-row ui-gap-l">
    <span role="status">
      {{ monthMove.text }} · Выбери день: 📅 запланировать, ✓ отметить выполненной
    </span>
    <UiButton ref="cancelButton" kind="chip" @click="cancel">Отмена</UiButton>
  </div>
  <div class="ui-cal__month" data-part="grid">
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
      @click="!monthMove && $emit('pick', $event, c.d)"
    >
      <div class="ui-cal__num">{{ c.num }}</div>
      <div v-if="monthMove" class="ui-cal__zones">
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
