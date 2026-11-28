<!-- Regulars: by area, the most neglected first; paused last. ⏸ pause: drop its dates;
     ▶ resume: from today -->
<script setup>
import { computed, inject } from "vue";
import { Platform } from "obsidian";
import TaskAction from "../TaskAction.vue";
import GroupCard from "./GroupCard.vue";
import { TaskText } from "#/entities/task/index.js";
import { ruleText } from "../../lib/calendar.js";
import TaskCard from "../TaskCard/index.vue";
import { dm } from "#/shared/lib/dates.js";

const RESUME = "resume: from today, on the first day its rule allows";
const view = inject("calendar");
const ctx = computed(() => view.ctx);
// paused / resumed at once (the panel's, kept across a tab switch)
const flipped = inject("flipped");

const groups = computed(() => {
  const { model, today, areas } = ctx.value;

  return areas.group(model.regulars, t => {
    const next = t.date, task = view.info(t), flip = flipped.has(task.key);
    const variants = t.variants, variant = t.currVariant;

    return {
      task, variants, name: t.name, flip, paused: flip ? !t.isPaused : !next,
      rule: `${ruleText(t.rule)}  ·  `,
      history: `  ·  ${model.regularHistory(t)}`,
      when: variants.length ? `next: ${variant} · ${next ? dm(next) : "⏸ paused"}`
        : next ? `next ${dm(next)}` : "⏸ paused",
      late: !!next && next < today,
      button: next ? { icon: "⏸", title: "pause: drop its dates" } : { icon: "▶", title: RESUME },
    };
  });
});

// at once; the new data follows the write
const pause = c => {
  const t = view.task(c.task.key);

  if (!t) return;
  flipped.add(c.task.key);
  view.actions.pauseOrResume(t);
};
</script>

<template>
  <GroupCard
    v-for="g in groups"
    :key="g.key"
    :title="g.title"
    :fold-count="Platform.isMobile ? g.cards.length : null"
  >
    <TaskCard
      v-for="c in g.cards"
      :key="c.task.key"
      :task="c.task"
      :paused="c.paused"
    >
      <template v-if="c.variants.length" #text>
        <TaskText :task="{ ...c.task, text: c.name }" /> · {{ c.variants.join(" ↔ ") }}
      </template>
      <!-- one line: the rule, when (late: in red), the history; no spaces between them -->
      <template #meta>{{ c.rule }}<span
        v-if="c.late"
        class="ui-cal__late"
      >{{ c.when }}</span><span
        v-else
      >{{ c.when }}</span>{{ c.history }}</template>
      <template #extra>
        <TaskAction
          :label="c.paused ? 'Resume' : 'Pause'"
          :title="c.button.title"
          :disabled="c.flip"
          @run="pause(c)"
        >{{ c.button.icon }}</TaskAction>
      </template>
    </TaskCard>
  </GroupCard>
</template>
