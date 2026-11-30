<!-- The desktop week: today (or the week's first day) in a tall octagon, its date in a
     medallion, beside the other six in two rows of three; each day's load under its date, each
     day scrolls. -->
<script setup>
import { computed } from "vue";
import CalendarDay from "../CalendarDay.vue";

const props = defineProps({
  days: { type: Array, required: true },
  today: { type: String, default: null },
});
const focusDay = computed(() => props.days.includes(props.today) ? props.today : props.days[0]);
</script>

<template>
  <div class="ui-cal__week" data-part="grid">
    <CalendarDay
      v-for="d in days"
      :key="d"
      :day="d"
      :focus="d === focusDay"
      clip
      ring
      format="ddd D"
    />
  </div>
</template>
