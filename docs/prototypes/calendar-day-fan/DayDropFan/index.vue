<script setup>
import { computed, inject, onMounted, onUnmounted, ref, watch } from "vue";
import { clearDrag, pickWeekDay } from "../drag.js";
import { vTip } from "#/shared/ui/tooltip.js";
import { donePath, fanSize, sectorPath } from "../dayFan.js";

const view = inject("calendar");
const fan = computed(() => view.drag.fan);
const svg = ref(null);
const firstSector = ref(null);
const setFirstSector = el => { firstSector.value = el; };

function cancel() {
  fan.value?.trigger.focus({ preventScroll: true });
  clearDrag(view);
}

function outside(e) {
  const path = e.composedPath();

  if (!path.includes(svg.value) && !path.includes(fan.value?.trigger)) clearDrag(view);
}

function focusDay() {
  if (fan.value) firstSector.value?.focus({ preventScroll: true });
}

let doc;
onMounted(() => {
  doc = svg.value.ownerDocument;
  doc.addEventListener("click", outside, true);
  focusDay();
});
onUnmounted(() => doc.removeEventListener("click", outside, true));
watch(fan, focusDay, { flush: "post" });

const days = computed(() => {
  const { days: dates, today } = view.ctx;

  return dates.map((date, i) => {
    const day = window.moment(date), fullDate = day.format("DD.MM.YYYY");

    return {
      date, weekday: day.format("dd"), number: day.format("D"), today: date === today,
      angle: fan.value.angles[i], canComplete: date <= today,
      planTitle: `Запланировать на ${fullDate}`, doneTitle: `Выполнено ${fullDate}`,
    };
  });
});
</script>

<template>
  <svg
    ref="svg"
    class="ui-day-fan"
    role="group"
    aria-label="Выбери день переноса"
    :viewBox="`-${fanSize / 2} -${fanSize / 2} ${fanSize} ${fanSize}`"
    :style="{
      left: fan.x + 'px', top: fan.y + 'px', width: fan.size + 'px', height: fan.size + 'px',
    }"
    @keydown.esc.stop.prevent="cancel"
  >
    <g
      v-for="(d, i) in days"
      :key="d.date"
      class="ui-day-fan__day"
      :class="{ 'ui-day-fan__day--today': d.today }"
      :data-day="d.date"
      :transform="`rotate(${d.angle})`"
    >
      <path
        :ref="i === 0 ? setFirstSector : null"
        v-tip="d.planTitle"
        class="ui-day-fan__sector"
        :d="sectorPath"
        role="button"
        tabindex="0"
        :aria-label="d.planTitle"
        @click.stop="pickWeekDay(view, d.date, false)"
        @keydown.enter.prevent="pickWeekDay(view, d.date, false)"
        @keydown.space.prevent="pickWeekDay(view, d.date, false)"
      />
      <template v-if="d.canComplete">
        <path
          v-tip="d.doneTitle"
          class="ui-day-fan__sector ui-day-fan__done"
          :d="donePath"
          role="button"
          tabindex="0"
          :aria-label="d.doneTitle"
          @click.stop="pickWeekDay(view, d.date, true)"
          @keydown.enter.prevent="pickWeekDay(view, d.date, true)"
          @keydown.space.prevent="pickWeekDay(view, d.date, true)"
        />
        <text
          class="ui-day-fan__label ui-day-fan__check"
          dominant-baseline="central"
          :transform="`translate(156 0) rotate(${-d.angle})`"
        >✓</text>
      </template>
      <g class="ui-day-fan__label" :transform="`translate(111 0) rotate(${-d.angle})`">
        <circle class="ui-day-fan__disc" r="22" />
        <circle class="ui-day-fan__ring" r="25" />
        <text y="-2">{{ d.weekday }}</text>
        <text class="ui-day-fan__number" y="14">{{ d.number }}</text>
      </g>
    </g>
  </svg>
</template>
