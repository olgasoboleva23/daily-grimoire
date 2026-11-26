<!-- Goals: per goal "X of Y this week", Mon–Sun dots (done, missed, planned or none; the page's day
     ringed), the minimum version and how often it was done -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadGoals } from "../model/store/goals.js";
import { goalStore } from "#/entities/goal/index.js";
import { taskStore } from "#/entities/task/index.js";
import { vTip } from "#/shared/ui/tooltip.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openGoal } from "./openGoal.js";
</script>

<template>
  <UiWidget
    :card="{ title: 'Goals' }"
    :load="loadGoals"
    :stores="[goalStore.goals, taskStore.version]"
  >
    <template #button>
      <UiButton
        kind="add"
        class="ui-card__add"
        title="New goal"
        @click="openGoal()"
      >+</UiButton>
    </template>
    <template #default="{ data }">
      <div class="ui-goals ui-col ui-gap-l">
        <div
          v-for="g in data.goals"
          :key="g.key"
          v-tip="g.plan"
          class="ui-goal"
        >
          <div class="ui-goal__head ui-row ui-between ui-gap-m">
            <div class="ui-row ui-gap-s">
              <span class="ui-goal__name">{{ g.name }}</span>
              <UiButton title="Edit goal" @click="openGoal(g)">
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
    </template>
  </UiWidget>
</template>
