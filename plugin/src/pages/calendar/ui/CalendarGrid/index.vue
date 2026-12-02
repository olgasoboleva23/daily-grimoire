<!-- The days: 7 columns (the week) or a month grid; on the phone the month is dots per day and
     the picked day (today, or the month's first) as a day card under it. Month: a click on a day's
     number or empty space opens its week; on the phone it picks the day shown under the grid -->
<script setup>
import { computed, inject } from "vue";
import { Platform } from "obsidian";
import CalendarDay from "../CalendarDay.vue";
import UiIcon from "#/shared/ui/UiIcon.vue";
import PickBar from "../PickBar.vue";
import WeekGrid from "./WeekGrid.vue";
import DateGrid from "./DateGrid.vue";
import PhoneWeek from "./PhoneWeek.vue";
import PhoneMonth from "./PhoneMonth.vue";
import { dateFor, pickedDay } from "../../lib/tabState.js";

const EMPTY = [".ui-cal__num", ".ui-cal__marks", ".ui-cal__marks *", ".ui-cal__dots",
  ".ui-cal__dots *", ".ui-cal__cell-head", ".ui-cal__load", ".ui-cal__load *"].join(", ");
const sameMonth = (a, b) => a.slice(0, 7) === b.slice(0, 7);
const view = inject("calendar");
const movingTask = inject("movingTask");
const picker = inject("pick");
const ctx = computed(() => view.ctx);
const state = view.state;
const phone = Platform.isMobile;
const layout = computed(() => ctx.value.view === "week" ? "week" : phone ? "phone" : "month");

const picked = computed(() => pickedDay(state, ctx.value));

const weekdays = computed(() =>
  ctx.value.days.slice(0, 7)
    .map(d => window.moment(d).format(phone ? "dd" : "ddd")));

// a month's cell: today, the phone's picked day, a day of another month; on the phone a dot per
// task (open pink, done gold), 3 at most and "+N"
const cells = computed(() => {
  const { days, today, base, model, shown } = ctx.value;
  const p = layout.value === "phone" ? picked.value : null;

  return days.map(d => {
    const es = model.byDay[d].filter(e => e.kind !== "ghost" && !model.hiddenBy(e, shown));

    return {
      d, num: String(+d.slice(8)),
      today: d === today, picked: d === p,
      outside: ctx.value.view === "month" && !sameMonth(d, base),
      dots: es.slice(0, 3).map((e, i) => ({ i, kind: e.kind })),
      load: model.dayLoad(d),
      more: es.length > 3 ? `+${es.length - 3}` : null,
    };
  });
});

function pick(e, d) {
  if (movingTask.value) return picker.choose(d);
  if (!(e.target === e.currentTarget || e.target.matches(EMPTY))) return;
  if (phone) { state.picked = d; return; }

  Object.assign(state, { date: dateFor(d, "week", ctx.value.today), view: "week" });
}
</script>

<template>
  <PickBar v-if="movingTask" />
  <div v-if="phone" class="ui-cal__phone-grid" data-part="grid">
    <PhoneWeek
      v-if="layout === 'week' && !movingTask"
      :days="ctx.days"
      :picked="picked"
      @pick="state.picked = $event"
    />
    <PhoneMonth
      v-else
      :weekdays="weekdays"
      :cells="cells"
      @pick="pick"
    />
    <CalendarDay
      v-if="!movingTask || picker.previewDay.value"
      :key="picked"
      :day="picked"
      :focus="layout === 'week'"
      :ring="layout === 'week'"
      format="dddd D MMMM"
    >
      <div v-if="picker.previewDay.value" class="ui-cal__task ui-cal__pick-preview">
        <template v-if="picked < ctx.today">
          <UiIcon name="done" /> <s>{{ movingTask.text }}</s>
        </template>
        <template v-else>{{ movingTask.text }}</template>
      </div>
    </CalendarDay>
  </div>
  <WeekGrid v-else-if="layout === 'week' && !movingTask" :days="ctx.days" :today="ctx.today" />
  <DateGrid
    v-else
    :weekdays="weekdays"
    :cells="cells"
    @pick="pick"
  />
</template>
