<script setup>
import { computed, provide, ref } from "vue";
import { Platform } from "obsidian";
import { DATA, DATABASE } from "#/shared/config/index.js";
import { Collection } from "#/shared/db/collection.js";
import { useObsidian } from "#/shared/lib/vueApp.ts";
import { useBusy, useNewDay } from "#/shared/lib/use.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { CycleCard } from "#/widgets/cycle/index.js";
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
const root = ref(null), owner = useObsidian(), today = ref(todayYmd());
const date = computed(() => state.date ?? today.value);
const go = day => { state.date = day === today.value ? null : day; };

useNewDay(owner, day => { today.value = day; });
provide("dashboardDate", date);
const busy = useBusy(owner, path => path !== DATABASE && path.startsWith(`${DATA}/`),
  () => root.value, "ui-dash--busy");
owner.register(Collection.watch({
  onChange: (_reader, scope) => { if (scope !== "pomodoro") busy(); },
}));
const drawn = () => root.value.classList.remove("ui-dash--busy");
</script>

<template>
  <div
    ref="root"
    class="ui-view__page markdown-preview-view markdown-rendered dashboard ui-dash"
    :data-date="date"
    @ui-drawn="drawn"
  >
    <div class="ui-busy">
      <div class="ui-busy__pill" title="saving…"><span class="ui-busy__star">✦</span></div>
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
        <DailyNoteCard :date="date" />
      </div>
      <div class="ui-dash__columns">
        <div class="ui-dash__column">
          <LevelTodayCard :day="date" :today="today" @drawn="drawn" />
          <CycleCard />
          <PomodoroCard />
          <GoalsCard :day="date" :today="today" @drawn="drawn" />
        </div>
        <div class="ui-dash__column">
          <LifeAreasCard :day="date" @drawn="drawn" />
          <WeightCard :day="date" :today="today" @drawn="drawn" />
        </div>
        <div class="ui-dash__column">
          <XpTodayCard :day="date" @drawn="drawn" />
          <QuestsCard />
          <MarketCard :today="today" @drawn="drawn" />
          <UiCard title="Finance" class="ui-dash__finance">
            <FinanceMonthCard />
            <SavingsCard />
          </UiCard>
        </div>
      </div>
    </div>
  </div>
</template>
