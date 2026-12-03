<!-- The phone month emits a pick when a date is tapped. -->
<script setup>
import { inject } from "vue";
import PickDay from "../PickDay.vue";

const movingTask = inject("movingTask");
const pick = inject("pick");

defineProps({
  weekdays: { type: Array, required: true },
  cells: { type: Array, required: true },
});
defineEmits(["pick"]);
</script>

<template>
  <div class="ui-cal__month">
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
      @click="$emit('pick', c.d)"
    >
      <div class="ui-cal__num">{{ c.num }}</div>
      <div class="ui-cal__dots">
        <i
          v-for="dot in c.dots"
          :key="dot.i"
          :class="['ui-cal__dot', `ui-cal__dot--${dot.kind}`]"
        />
        <span v-if="c.more" class="ui-cal__dots-more">{{ c.more }}</span>
      </div>
      <PickDay v-if="movingTask" :day="c.d" />
    </div>
  </div>
</template>
