<!-- One card per month, with a date heading over each day's first task. -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../../lib/calendarDate.js";
import { computed, inject } from "vue";
import GroupCard from "./GroupCard.vue";
import PanelTask from "./PanelTask.vue";
import { diffDays } from "#/shared/lib/dates.js";

const props = defineProps({ items: { type: Array, required: true } });
const view = inject("calendar");
const months = computed(() => {
  const groups = [];
  const { today, areas } = view.ctx;

  for (const t of props.items) {
    const month = t.date.slice(0, 7);

    if (groups.at(-1)?.key !== month) {
      const year = month.startsWith(today.slice(0, 4)) ? undefined : "numeric";
      groups.push({ key: month, title: calendarDate(t.date, { month: "long", year }), cards: [] });
    }

    const cards = groups.at(-1).cards;
    const day = cards.at(-1)?.task.date === t.date
      ? null : calendarDate(t.date, { day: "numeric", month: "short", weekday: "short" });
    const area = t.task.isBirthday ? tr("planning.calendar.birthday") : areas.title(t.task.area);

    cards.push({
      task: t, date: day && `📅 ${day}`,
      meta: `${area} · ${tr("planning.calendar.inDays", { days: diffDays(t.date, today) })}`,
    });
  }

  return groups;
});
</script>

<template>
  <GroupCard v-for="g in months" :key="g.key" :title="`${g.title} · ${g.cards.length}`">
    <template v-for="c in g.cards" :key="c.task.sourceKey">
      <div v-if="c.date" class="ui-cal__date">{{ c.date }}</div>
      <PanelTask :task="c.task" :meta="c.meta" />
    </template>
  </GroupCard>
</template>
