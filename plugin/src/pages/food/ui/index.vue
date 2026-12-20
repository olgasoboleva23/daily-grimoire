<script setup>
import { pages } from "#/shared/config/index.js";
import { t } from "#/shared/i18n/index.js";
import UiTabs from "#/shared/ui/UiTabs/index.vue";
import UiWidget from "#/shared/ui/UiWidget.vue";
import Diary from "./Diary.vue";
import MealPlanning from "./Planning/index.vue";
import RecipeBook from "./RecipeBook/index.vue";
import { diary, recipes } from "./panels.js";

const props = defineProps({ state: { type: Object, required: true } });
const state = props.state;
const tabs = [
  { key: "diary", text: t("food.diary") },
  { key: "recipes", text: t("food.recipes") },
  { key: "planning", text: t("food.plan.title") },
];
</script>

<template>
  <div class="ui-view__page markdown-preview-view markdown-rendered dashboard">
    <h2>{{ pages.food.title }}</h2>
    <UiTabs v-model="state.tab" :tabs="tabs" on-background />
    <KeepAlive>
      <UiWidget
        v-if="state.tab === 'diary'"
        key="diary"
        v-slot="widget"
        v-bind="diary"
        :card="{ meta: ['hero'] }"
      >
        <Diary :state="widget" />
      </UiWidget>
      <MealPlanning v-else-if="state.tab === 'planning'" />
      <UiWidget
        v-else
        key="recipes"
        v-slot="widget"
        v-bind="recipes"
        :card="{ meta: ['hero'] }"
      >
        <RecipeBook :state="widget" />
      </UiWidget>
    </KeepAlive>
  </div>
</template>
