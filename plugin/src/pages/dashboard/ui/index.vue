<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, provide, ref, shallowReactive } from "vue";
import { Platform } from "obsidian";
import { useObsidian } from "#/shared/lib/vueApp.ts";
import { useNewDay } from "#/shared/lib/use.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { CycleCard } from "#/widgets/cycle/index.js";
import { CompassButton, openCompass } from "#/features/compass/index.js";
import { DailyNoteCard } from "#/widgets/daily-note/index.js";
import { FinanceMonthCard } from "#/widgets/finance/index.js";
import { GoalsCard } from "#/widgets/goals/index.js";
import { MarketCard } from "#/widgets/market/index.js";
import { PomodoroCard } from "#/widgets/pomodoro/index.js";
import { QuestsCard } from "#/widgets/quests/index.js";
import { SavingsCard } from "#/widgets/savings/index.js";
import { WeightCard } from "#/widgets/weight/index.js";
import { XpTodayCard, LifeAreasCard, LevelTodayCard } from "#/widgets/xp/index.js";
import UiCard from "#/shared/ui/UiCard/index.vue";
import DashboardDate from "./DashboardDate.vue";

defineOptions({ name: "DashboardPage" });
const props = defineProps({ state: { type: Object, required: true } });
const state = props.state;
const owner = useObsidian(), today = ref(todayYmd());
const date = computed(() => state.date ?? today.value);
const go = day => { state.date = day === today.value ? null : day; };

useNewDay(owner, day => { today.value = day; });
provide("dashboardDate", date);
const pending = shallowReactive(new Set());
provide("dashboardLoads", pending);
</script>

<template>
  <div
    class="ui-view__page markdown-preview-view markdown-rendered dashboard ui-dash"
    :data-date="date"
    :class="{ 'ui-dash--busy': pending.size }"
  >
    <div class="ui-busy">
      <div class="ui-busy__pill" :title="t('widgets.dashboard.refresh')">
        <span class="ui-busy__star">✦</span>
      </div>
    </div>
    <div class="ui-dash__content">
      <div class="ui-dash__top">
        <div class="ui-dash__date ui-nav ui-row ui-gap-l">
          <DashboardDate
            :date="date"
            :today="today"
            :phone="Platform.isMobile"
            @go="go"
          />
        </div>
        <div class="ui-row ui-gap-s">
          <CompassButton @click="openCompass()" />
          <DailyNoteCard :date="date" />
        </div>
      </div>
      <div class="ui-dash__columns">
        <div class="ui-dash__column">
          <LevelTodayCard :day="date" :today="today" />
          <CycleCard />
          <PomodoroCard />
          <GoalsCard :day="date" :today="today" />
        </div>
        <div class="ui-dash__column">
          <LifeAreasCard :day="date" />
          <WeightCard :day="date" :today="today" />
        </div>
        <div class="ui-dash__column">
          <XpTodayCard :day="date" />
          <QuestsCard />
          <MarketCard />
          <UiCard :title="t('widgets.finance.title')" class="ui-dash__finance">
            <FinanceMonthCard />
            <SavingsCard />
          </UiCard>
        </div>
      </div>
    </div>
  </div>
</template>
