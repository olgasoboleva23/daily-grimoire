<!-- Goals: per goal "X of Y this week", Mon–Sun dots (done, missed, planned or none; the page's day
     ringed), the minimum version and how often it was done -->
<script setup>
import { vTip } from "#/shared/ui/tooltip.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openWindow } from "#/shared/ui/Window/index.ts";
import { GoalWindow } from "#/entities/goal/index.js";
import { taskStore } from "#/entities/task/index.js";

const isReferenced = key => [...taskStore.records.values()].some(task => task.goal === key);
const edit = g => openWindow(GoalWindow, { id: g?.key, before: g?.record, isReferenced });

defineProps({ state: { type: Object, required: true } });
</script>

<template>
  <div class="ui-goals ui-col ui-gap-l">
    <div
      v-for="g in state.data.goals"
      :key="g.key"
      v-tip="g.plan"
      class="ui-goal"
    >
      <div class="ui-goal__head ui-flex ui-between ui-gap-m">
        <span class="ui-goal__name">{{ g.name }}</span>
        <UiButton title="Edit goal" @click="edit(g)"><span class="ui-pencil">✎</span></UiButton>
        <span class="ui-goal__count">{{ g.count }} this week</span>
      </div>
      <div class="ui-goal__dots ui-flex ui-gap-s">
        <span
          v-for="d in g.dots"
          :key="d.day"
          v-tip="d.day"
          :class="[
            'ui-goal__dot',
            `ui-goal__dot--${d.status}`,
            { 'ui-goal__dot--sel': d.sel },
          ]"
        />
      </div>
      <div v-if="g.min" class="ui-goal__min">{{ g.min }}</div>
    </div>
    <UiButton kind="add" title="New goal" @click="edit()">+</UiButton>
  </div>
</template>
