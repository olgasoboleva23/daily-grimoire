<!-- Desktop month cells: a day's number, its load and its tasks; while a task is picked, 📅 and
     ✓ mark each day's action; dragging reveals its drop target. -->
<script setup>
import { computed, inject } from "vue";
import UiIcon from "#/shared/ui/UiIcon.vue";
import DayFill from "../DayFill.vue";
import DayRing from "../DayRing.vue";
import DayZones from "../DayZones.vue";
import PickDay from "../PickDay.vue";

defineProps({ weekdays: { type: Array, required: true }, cells: { type: Array, required: true } });
defineEmits(["pick"]);
const view = inject("calendar");
const movingTask = inject("movingTask");
const pick = inject("pick");
const zones = computed(() => view.drag.active && !view.drag.fan);
</script>

<template>
  <div class="ui-cal__month" data-part="grid">
    <div v-for="w in weekdays" :key="w" class="ui-cal__weekday ui-text-center">{{ w }}</div>
    <div
      v-for="c in cells"
      :key="c.d"
      :ref="c === cells[0] ? pick.setFirstDay : undefined"
      :class="['ui-cal__cell', {
        'ui-cal__cell--today': c.today,
        'ui-cal__cell--picked': c.picked,
        'ui-cal__cell--outside': c.outside,
        'ui-cal__cell--target': c.d === pick.target.value,
      }]"
      :data-day="c.d"
      @click="(movingTask || $event.target === $event.currentTarget) && $emit('pick', c.d)"
    >
      <div class="ui-cal__cell-head ui-row ui-gap-xs" @click="!movingTask && $emit('pick', c.d)">
        <div class="ui-cal__num">{{ c.num }}</div>
        <div class="ui-cal__load ui-row ui-gap-2xs ui-grow">
          <DayRing :done="c.load.done" :total="c.load.total" />
          <span>{{ c.load.done }}/{{ c.load.total }} · ★{{ c.load.stars }}</span>
        </div>
        <PickDay v-if="movingTask" :day="c.d" />
      </div>
      <div :inert="!!movingTask">
        <DayFill :day="c.d" compact @pick="!movingTask && $emit('pick', $event)" />
      </div>
      <div
        v-if="movingTask && !pick.restoring.value"
        class="ui-cal__task ui-cal__pick-preview"
        aria-hidden="true"
      >
        <template v-if="c.d < view.ctx.today">
          <UiIcon name="done" /> <s>{{ movingTask.text }}</s>
        </template>
        <template v-else>{{ movingTask.text }}</template>
      </div>
      <DayZones v-if="zones" :day="c.d" />
    </div>
  </div>
</template>
