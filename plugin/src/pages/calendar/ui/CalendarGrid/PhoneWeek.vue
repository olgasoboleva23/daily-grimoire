<script setup>
import { calendarDate } from "../../lib/calendarDate.js";
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

const props = defineProps({
  days: { type: Array, required: true },
  picked: { type: String, required: true },
});
defineEmits(["pick"]);
const view = inject("calendar");
const cells = computed(() => props.days.map(day => ({
  day, weekday: calendarDate(day, { weekday: "short" }).slice(0, 2), num: Number(day.slice(8)),
  ...view.ctx.model.dayProgress(day),
})));
</script>

<template>
  <div class="ui-cal__month ui-cal__month--week">
    <UiButton
      v-for="c in cells"
      :key="c.day"
      kind="text"
      class="ui-cal__cell ui-col ui-center ui-nowrap"
      :class="{
        'ui-cal__cell--picked': c.day === picked,
        'ui-cal__cell--today': c.day === view.ctx.today,
      }"
      :data-day="c.day"
      :aria-pressed="c.day === picked"
      :aria-current="c.day === view.ctx.today ? 'date' : null"
      :title="`${c.day} · ${c.done} / ${c.planned}`"
      @click="$emit('pick', c.day)"
    >
      <span>{{ c.weekday }}</span>
      <strong>{{ c.num }}</strong>
      <small>{{ c.done }}/{{ c.planned }}</small>
    </UiButton>
  </div>
</template>
