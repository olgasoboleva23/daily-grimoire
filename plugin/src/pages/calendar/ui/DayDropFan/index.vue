<script setup>
import { computed, inject } from "vue";
import { useDropZone } from "../drag.js";
import { donePath, fanSize, sectorPath } from "../dayFan.js";

const view = inject("calendar");
const fan = computed(() => view.drag.fan);
const days = computed(() => {
  const { days: dates, today } = view.ctx;

  return dates.map((date, i) => {
    const day = window.moment(date);

    return {
      date, weekday: day.format("dd"), number: day.format("D"), today: date === today,
      angle: fan.value.angles[i],
      plan: date >= today ? useDropZone(view, () => date) : null,
      done: date <= today ? useDropZone(view, () => date, true) : null,
    };
  });
});
</script>

<template>
  <svg
    class="ui-day-fan"
    :viewBox="`-${fanSize / 2} -${fanSize / 2} ${fanSize} ${fanSize}`"
    :style="{
      left: fan.x + 'px', top: fan.y + 'px', width: fan.size + 'px', height: fan.size + 'px',
    }"
  >
    <g
      v-for="d in days"
      :key="d.date"
      class="ui-day-fan__day"
      :class="{ 'ui-day-fan__day--over': d.plan?.over, 'ui-day-fan__day--today': d.today }"
      :data-day="d.date"
      :transform="`rotate(${d.angle})`"
    >
      <path
        v-if="d.plan"
        class="ui-day-fan__sector ui-day-fan__plan"
        :d="sectorPath"
        @dragenter="d.plan.enter"
        @dragover="d.plan.enter"
        @dragleave="d.plan.leave"
        @drop="d.plan.drop"
      />
      <path v-else class="ui-day-fan__sector ui-day-fan__sector--off" :d="sectorPath" />
      <template v-if="d.done">
        <path
          class="ui-day-fan__sector ui-day-fan__done"
          :class="{ 'ui-day-fan__done--over': d.done.over }"
          :d="donePath"
          @dragenter="d.done.enter"
          @dragover="d.done.enter"
          @dragleave="d.done.leave"
          @drop="d.done.drop"
        />
        <text
          class="ui-day-fan__label ui-day-fan__check"
          dominant-baseline="central"
          :transform="`translate(156 0) rotate(${-d.angle})`"
        >✓</text>
      </template>
      <g class="ui-day-fan__label" :transform="`translate(111 0) rotate(${-d.angle})`">
        <circle class="ui-day-fan__disc" r="22" />
        <circle v-if="d.plan?.over" class="ui-day-fan__ring" r="25" />
        <text y="-2">{{ d.weekday }}</text>
        <text class="ui-day-fan__number" y="14">{{ d.number }}</text>
      </g>
    </g>
  </svg>
</template>
