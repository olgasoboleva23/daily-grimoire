<script setup>
import { computed, inject } from "vue";
import DayFill from "./DayFill.vue";

const props = defineProps({
  day: { type: String, required: true },
  format: { type: String, required: true },
});
const view = inject("calendar");
const head = computed(() => window.moment(props.day).format(props.format));
const today = computed(() => props.day === view.ctx.today);
</script>

<template>
  <div :class="['ui-cal__day', { 'ui-cal__day--today': today }]">
    <div class="ui-cal__head ui-text-center">{{ head }}</div>
    <DayFill :day="day" />
  </div>
</template>
