<script setup>
import { computed, inject } from "vue";
import { useDropZone } from "./drag.js";

const props = defineProps({ day: { type: String, required: true } });
const view = inject("calendar");
const label = computed(() => `📅 ${window.moment(props.day).format("D MMM")}`);
const plan = computed(() =>
  props.day >= view.ctx.today ? useDropZone(view, () => props.day) : null);
const done = computed(() =>
  props.day <= view.ctx.today ? useDropZone(view, () => props.day, true) : null);
</script>

<template>
  <div class="ui-cal__zones">
    <div
      v-if="plan"
      :class="['ui-cal__zone ui-cal__zone--plan ui-grow ui-center',
               { 'ui-cal__zone--over': plan.over }]"
      @dragover="plan.enter"
      @dragleave="plan.leave"
      @drop="plan.drop"
    >{{ label }}</div>
    <div
      v-if="done"
      :class="['ui-cal__zone ui-cal__zone--done ui-center',
               { 'ui-cal__zone--over': done.over }]"
      @dragover="done.enter"
      @dragleave="done.leave"
      @drop="done.drop"
    >✓</div>
  </div>
</template>
