<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../lib/calendarDate.js";
import { computed, inject, ref } from "vue";
import { newTask } from "#/features/new-task/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import DayFill from "./DayFill.vue";
import DayRing from "./DayRing.vue";

const props = defineProps({
  day: { type: String, required: true },
  format: { type: Object, required: true },
  focus: Boolean,
  clip: Boolean,
  ring: Boolean,
  allowCreate: Boolean,
});
const view = inject("calendar");
const body = ref(null);
const weekday = computed(() => calendarDate(props.day, { weekday: "short" }));
const number = computed(() => Number(props.day.slice(8)));
const head = computed(() => props.format.month
  ? calendarDate(props.day, props.format) : `${weekday.value} ${number.value}`);
const today = computed(() => props.day === view.ctx.today);
const medal = computed(() => props.ring && props.focus);
const load = computed(() => view.ctx.model.dayLoad(props.day));
</script>

<template>
  <div
    :class="[
      'ui-cal__day',
      { 'ui-cal__day--today': today, 'ui-cal__day--focus': focus },
    ]"
  >
    <UiButton
      v-if="allowCreate && !view.drag.active"
      kind="add"
      class="ui-cal__day-add"
      :title="tr('planning.calendar.createOn', { date: calendarDate(day) })"
      @click="newTask(null, day)"
    >+</UiButton>
    <div v-if="medal" class="ui-cal__head ui-cal__head--medal ui-center">
      <DayRing :done="load.done" :total="load.total" />
      <span class="ui-cal__head-day">{{ weekday }}</span>{{ " " }}<span
        class="ui-cal__head-num"
      >{{ number }}</span>
    </div>
    <div v-else class="ui-cal__head ui-text-center">{{ head }}</div>
    <div v-if="ring" class="ui-cal__load ui-center ui-gap-xs">
      <DayRing v-if="!medal" :done="load.done" :total="load.total" />
      <span>{{ load.done }}/{{ load.total }} · ★{{ load.stars }}</span>
    </div>
    <div ref="body" class="ui-cal__day-body">
      <DayFill :scroll-body="body" :day="day" :clip="clip" />
      <slot />
    </div>
    <slot name="drop-target" />
  </div>
</template>
