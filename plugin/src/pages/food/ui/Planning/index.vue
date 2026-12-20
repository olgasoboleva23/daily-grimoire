<script setup>
import { computed, ref } from "vue";
import { t, d } from "#/shared/i18n/index.js";
import { addDays, todayYmd, weekOf } from "#/shared/lib/dates.js";
import { useNewDay } from "#/shared/lib/use.js";
import { useObsidian } from "#/shared/lib/vueApp.ts";
import { useModelRange } from "#/shared/db/index.js";
import { askValue, confirm, openWindow } from "#/shared/ui/Window/index.ts";
import { say } from "#/shared/ui/notice.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiDateNav from "#/shared/ui/UiDateNav.vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import UiFailed from "#/shared/ui/UiFailed.vue";
import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import {
  MealPlan, MealPlanOperations as Plan, MealSlot, useFoodSettingsStore,
} from "#/entities/food-log/index.js";
import { useShoppingListStore } from "#/entities/product/index.js";
import { MealWeek } from "../../model/mealWeek.js";
import { pickMeal } from "./pickMeal.js";
import SlotsWindow from "./SlotsWindow.vue";
import MealGrid from "./MealGrid.vue";
import MealWindow from "./MealWindow.vue";
import { CookingOperations } from "../../operation/cooking.js";
import { MealPlanTask } from "../../model/mealPlanTask.js";
import CalendarWindow from "./CalendarWindow.vue";
import ShoppingWindow from "./ShoppingWindow.vue";

const settings = useFoodSettingsStore();
const catalog = useFoodCatalogStore();
const shopping = useShoppingListStore();
const today = ref(todayYmd());
const start = ref(null);
const picked = ref(null);
useNewDay(useObsidian(), date => { today.value = date; });
const dates = computed(() => weekOf(start.value ?? today.value));
const range = computed(() => ({ from: dates.value[0], to: dates.value[6] }));
const { data, error, retry } = useModelRange(MealPlan, range, Plan.index);
const week = computed(() =>
  new MealWeek(data.value ?? [], dates.value, catalog.history, today.value, settings.slots));
const products = computed(() =>
  week.value.products(catalog.available, shopping.entries, remaining.value));
const short = date => d(date, { day: "numeric", month: "short", timeZone: "UTC" });
const next = { planned: "eaten", eaten: "skipped", skipped: "planned" };
const selected = computed(() => ({ ids: week.value.cooks.map(c => c.days[0].id) }));
const links = useModelRange(MealPlanTask, selected, CookingOperations.index);
const cooked = computed(() => {
  const done = new Set((links.data.value ?? []).filter(l => l.role === "cook"
    && l.occurrence.completed_on).map(l => l.dayId));

  return new Set(week.value.cooks.filter(c => done.has(c.days[0].id)).map(c => c.plan.id));
});
const remaining = computed(() => week.value.remaining.filter(c => !cooked.value.has(c.plan.id)));

async function run(action) {
  try { await action(); }
  catch (error) { say(t("common.status.saveFailed", { error: error.message })); }
}

function showToday() {
  start.value = null;
  picked.value = null;
}

async function add(slot, date) {
  const item = await pickMeal();

  if (item) await Plan.add(slot, date, item);
}

async function overwrite(cards, from, to) {
  const slots = new Map(settings.slots.filter(s => !s.is_archived).map(s => [s.id, s]));
  const active = cards.filter(card => slots.has(card.slotId));

  return !active.length || confirm(t("food.plan.overwrite"), active.map(card => ({
    name: MealSlot.label(slots.get(card.slotId)),
    text: short(card.from < from ? from : card.from) + " – " + short(card.to > to ? to : card.to),
  })), t("common.actions.confirm"));
}

async function copy() {
  const { from, to } = range.value;
  const cards = data.value;

  if (await overwrite(cards, from, to)) await Plan.copyWeek(from, cards);
}

async function resize({ plan }, end) {
  const to = end ?? await askValue({
    title: t("food.plan.duration"), name: t("food.plan.until"),
    value: plan.to, type: "date", required: true,
  });

  if (!to || plan.to === to) return;
  const from = addDays(plan.to, 1);
  const cards = to > plan.to ? await Plan.index({ from, to, slotId: plan.slotId }) : [];

  if (await overwrite(cards, from, to)) await Plan.resize(plan, to, cards);
}

async function edit(cell, date) {
  const { name, days, plan } = cell;
  const choice = await openWindow(MealWindow, { name, days, date, until: plan.to,
    archived: cell.archived });

  if (!choice) return;
  if (choice.action === "clear") return Plan.clear(plan, choice.day);
  if (choice.action === "resize") return resize(cell);
  if (choice.action === "replace") {
    const item = await pickMeal(plan.item);

    if (item) await Plan.replace(plan, item);
    return;
  }

  return Plan.status(plan, choice.day, choice.status);
}

const toggle = (plan, day) => run(() => Plan.status(plan, day, next[day.status]));
const changeEnd = (cell, end) => run(() => resize(cell, end));
const showEditor = (cell, date) => run(() => edit(cell, date));
const showSearch = (slot, date) => run(() => add(slot, date));
</script>

<template>
  <div class="ui-food ui-col ui-gap-2xl">
    <UiCard :meta="['hero']" :wings="false">
      <div class="ui-food__head ui-row ui-wrap ui-gap-m">
        <UiDateNav
          :previous="t('food.week.previous')"
          :next="t('food.week.next')"
          :today-title="t('food.week.current')"
          @step="start = addDays(range.from, 7 * $event)"
          @today="showToday"
        >
          <span class="ui-food__week">{{ short(range.from) }} – {{ short(range.to) }}</span>
        </UiDateNav>
        <span class="ui-grow" />
        <span>
          {{ t("food.plan.count", {
            count: week.count, total: week.total, cooks: week.cooks.length,
          }) }}
        </span>
        <UiButton kind="chip" :disabled="!data || !!error" @click="run(copy)">
          {{ t("food.plan.copy") }}
        </UiButton>
        <UiButton
          kind="text"
          :title="t('food.slots.title')"
          @click="openWindow(SlotsWindow, { slots: settings.slots })"
        >⚙</UiButton>
      </div>
      <UiFailed v-if="error" :text="error" @retry="retry" />
      <MealGrid
        v-else-if="data"
        v-model:picked="picked"
        :week="week"
        :dates="dates"
        :today="today"
        :cooked="cooked"
        @add="showSearch"
        @edit="showEditor"
        @toggle="toggle"
        @resize="changeEnd"
      />
      <div v-else class="ui-card__skeleton" />
    </UiCard>
    <UiCard v-if="remaining.length && !error" :meta="['hero']" :wings="false">
      <div class="ui-row ui-wrap ui-gap-xl">
        <div class="ui-col ui-grow ui-gap-xs">
          <strong>{{ short(remaining[0].date) }}
            <template v-if="remaining.at(-1).date !== remaining[0].date">
              – {{ short(remaining.at(-1).date) }}
            </template>
          </strong>
          {{ t("food.plan.need", { cooks: remaining.length, items: products.length }) }}
        </div>
        <UiFailed v-if="links.error.value" :text="links.error.value" @retry="links.retry" />
        <UiButton
          v-else
          kind="chip"
          :disabled="!links.data.value || !remaining.length"
          @click="openWindow(CalendarWindow, { cooks: remaining, links: links.data.value })"
        >{{ t('food.plan.calendar') }} · {{ remaining.length }}</UiButton>
        <UiButton
          kind="chip"
          :disabled="!products.length"
          @click="openWindow(ShoppingWindow, { products })"
        >{{ t('food.plan.shopping') }} · {{ products.length }}</UiButton>
      </div>
    </UiCard>
  </div>
</template>
