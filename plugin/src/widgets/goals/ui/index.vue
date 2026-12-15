<!-- Goals: per goal "X of Y this week", Mon–Sun dots (done, missed, planned or none; the page's day
     ringed), the minimum version and how often it was done -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed } from "vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { GoalWeek } from "../model/goalWeek.js";
import { useGoalStore } from "#/entities/goal/index.js";
import { useTaskStore } from "#/entities/task/index.js";
import { vTip } from "#/shared/ui/tooltip.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openGoal } from "./openGoal.js";

const taskStore = useTaskStore();

const props = defineProps({
  day: { type: String, required: true },
  today: { type: String, required: true },
});
const goalStore = useGoalStore();
const dates = computed(() => GoalWeek.datesByGoal(taskStore.occurrences));
const goals = computed(() => (goalStore.goals ?? []).map(goal =>
  new GoalWeek(goal, dates.value.get(goal.key) ?? [], props.day, props.today)));
</script>

<template>
  <UiCard :title="t('widgets.goals.title')">
    <template #button>
      <UiButton
        kind="add"
        class="ui-card__add"
        :title="t('widgets.goals.new')"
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
            <UiButton :title="t('widgets.goals.edit')" @click="openGoal(g.goal)">
              <span class="ui-pencil">✎</span>
            </UiButton>
          </div>
          <span class="ui-goal__count">{{ g.count }} {{ t("widgets.goals.week") }}</span>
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
