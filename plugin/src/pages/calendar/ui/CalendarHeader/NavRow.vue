<!-- the navigation: ‹ the shown week or month ›, today (when it isn't shown), week / month,
     ✓ done, 🔁 repeats -->
<script setup>
import UiIcon from "#/shared/ui/UiIcon.vue";
import { computed, inject } from "vue";
import { Platform } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { dateFor, goTo, pickedDay } from "../../lib/tabState.js";
import { addDays, addMonths } from "#/shared/lib/dates.js";

const M = d => window.moment(d);
const view = inject("calendar");
const ctx = computed(() => view.ctx);
const state = view.state;

const nav = computed(() => {
  const { view: v, days, today, base } = ctx.value;

  return {
    v, other: v === "week" ? "month" : "week",
    title: v === "week"
      ? `${M(days[0]).format("D MMM")} – ${M(days.at(-1)).format("D MMM YYYY")}`
      : M(base).format("MMMM YYYY"),
    toToday: days.includes(today) ? null : (Platform.isMobile ? "☀️" : "today"),
  };
});

const go = date => {
  if (Platform.isMobile) state.picked = date;
  goTo(state, date, ctx.value);
};   // null: follow today

const step = n => {
  const { view: v, base } = ctx.value;
  const day = Platform.isMobile ? pickedDay(state, ctx.value) : base;

  if (v === "month") goTo(state, addMonths(base, n), ctx.value);
  else go(addDays(day, 7 * n));
};

const switchView = () => {
  const next = nav.value.other;

  if (Platform.isMobile) {
    const date = pickedDay(state, ctx.value);
    state.picked = date;
    state.date = dateFor(date, next, ctx.value.today);
  }

  state.view = next;
};

const showDone = () => { state.showDone = !state.showDone; };

const repeats = () => { state.showRepeats = !state.showRepeats; };
</script>

<template>
  <div class="ui-nav ui-row ui-gap-l" data-part="header">
    <UiButton kind="nav" title="previous" @click="step(-1)">‹</UiButton>
    <span class="ui-nav__title ui-text-center">{{ nav.title }}</span>
    <UiButton
      kind="nav"
      title="next"
      mirrored
      @click="step(1)"
    >›</UiButton>
    <UiButton
      v-if="nav.toToday"
      kind="chip"
      title="today"
      @click="go(null)"
    >{{ nav.toToday }}</UiButton>
    <UiButton
      kind="chip"
      :title="`switch to the ${nav.other} view`"
      @click="switchView"
    >{{ nav.v }}</UiButton>
    <UiButton kind="toggle" :on="state.showDone" @click="showDone">
      <UiIcon name="done" /> done
    </UiButton>
    <UiButton
      kind="toggle"
      :on="state.showSkipped"
      :aria-pressed="state.showSkipped"
      title="Показывать пропущенные задачи"
      @click="state.showSkipped = !state.showSkipped"
    ><UiIcon name="skipped" aria-hidden="true" /></UiButton>
    <UiButton
      kind="toggle"
      :on="state.showRepeats"
      :aria-pressed="state.showRepeats"
      title="show repeating tasks"
      @click="repeats"
    >🔁 repeats</UiButton>
  </div>
</template>
