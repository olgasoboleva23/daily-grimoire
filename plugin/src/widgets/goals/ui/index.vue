<!-- Goals: per goal "X of Y this week", Mon–Sun dots (done, missed, planned or none; the page's day
     ringed), the minimum version and how often it was done -->
<script setup>
import { computed, watch } from "vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { GoalWeek } from "../model/goalWeek.js";
import { Goal, useGoalStore } from "#/entities/goal/index.js";
import { taskStore } from "#/entities/task/index.js";
import { vTip } from "#/shared/ui/tooltip.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openGoal } from "./openGoal.js";

const props = defineProps({
  day: { type: String, required: true },
  today: { type: String, required: true },
});
const emit = defineEmits(["drawn"]);
const goalStore = useGoalStore();
const dates = computed(() => GoalWeek.datesByGoal(taskStore.tasks));
const goals = computed(() => Goal.fromRecords(goalStore.goals).map(goal =>
  new GoalWeek(goal, dates.value.get(goal.key) ?? [], props.day, props.today)));
watch(goals, () => emit("drawn"), { flush: "post" });
</script>

<template>
  <UiCard title="Goals">
    <template #button>
      <UiButton
        kind="add"
        class="ui-card__add"
        title="New goal"
        @click="openGoal()"
      >+</UiButton>
    </template>
    <div class="ui-goals ui-col ui-gap-l">
      <div
        v-for="g in goals"
        :key="g.goal.key"
        v-tip="g.goal.plan"
        class="ui-goal"
      >
        <div class="ui-goal__head ui-row ui-between ui-gap-m">
          <div class="ui-row ui-gap-s">
            <span class="ui-goal__name">{{ g.goal.name }}</span>
            <UiButton title="Edit goal" @click="openGoal(g.goal)">
              <span class="ui-pencil">✎</span>
            </UiButton>
          </div>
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
    </div>
  </UiCard>
</template>
