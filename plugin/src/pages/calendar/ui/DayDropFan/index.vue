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
      angle: fan.value.angles[i], zone: useDropZone(view, () => date),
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
      :class="{ 'ui-day-fan__day--over': d.zone.over, 'ui-day-fan__day--today': d.today }"
      :data-day="d.date"
      :transform="`rotate(${d.angle})`"
    >
      <path
        class="ui-day-fan__sector"
        :d="sectorPath"
        @dragenter="d.zone.enter"
        @dragover="d.zone.enter"
        @dragleave="d.zone.leave"
        @drop="d.zone.drop"
      />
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
        <circle v-if="d.zone.over" class="ui-day-fan__ring" r="25" />
        <text y="-2">{{ d.weekday }}</text>
        <text class="ui-day-fan__number" y="14">{{ d.number }}</text>
      </g>
    </g>
  </svg>
</template>
