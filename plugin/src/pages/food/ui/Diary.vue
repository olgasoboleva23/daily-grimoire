<!-- The food journal (block ui-food): a week, ‹ › to step it, today back; a row a day: what was
     eaten (a product: its name edits it; a dish 🍲: its name opens its window; × takes it off, ＋
     adds one: a fuzzy search of products and dishes, or a new one), the marks counted, each free
     journal's level after its lag (the reasons in the tip), 💊 the medication courses on that
     day, the day's note. ⚙ opens diary settings and export -->
<script>
import { todayYmd } from "#/shared/lib/dates.js";
import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import { useCourseStore } from "#/entities/course/index.js";
import { forFood } from "../lib/food.js";

const foodCatalogStore = useFoodCatalogStore();

export function loadFood() {
  return { ...foodCatalogStore.history, today: todayYmd() };
}
</script>

<script setup>
import UiIcon from "#/shared/ui/UiIcon.vue";
import { d as formatDate, t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { computed, inject, ref } from "vue";
import { Keymap } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiTable from "#/shared/ui/UiTable/index.vue";
import { openUi } from "#/shared/host/index.js";
import { vTip } from "#/shared/ui/tooltip.js";
import { addDays, weekOf } from "#/shared/lib/dates.js";
import { useModelRange } from "#/shared/db/useModelRange.js";
import { Journal, readJournalRange } from "#/entities/weight/index.js";
import { useTaskStore } from "#/entities/task/index.js";
import { DiaryOperations } from "../operation/diary.js";
import { FoodJournal } from "../model/foodJournal.js";
import UiFailed from "#/shared/ui/UiFailed.vue";
import {
  MealPlan, MealPlanOperations, FoodDay, readFoodRange, readMarks, removeEaten, setFoodNote,
} from "#/entities/food-log/index.js";
import { pickTrainingTask } from "./pickTrainingTask.js";
import { openWindow } from "#/shared/ui/Window/index.ts";
import { addEaten, editEaten } from "./eaten.js";
import MarksWindow from "./MarksWindow/index.vue";
import { openDish } from "#/widgets/dish-window/index.js";

defineOptions({ name: "FoodDiary" });
const taskStore = useTaskStore();

const courseStore = useCourseStore();
const courses = computed(() => courseStore.courses.map(forFood));
const ui = inject("ui", null);
const openMeds = e => ui ? ui.go("meds", {}, e)
  : openUi("meds", {}, Keymap.isModEvent(e));

const props = defineProps({ state: { type: Object, required: true } });
const d = computed(() => props.state.data);
const monday = ref(weekOf(d.value.today)[0]);
const days = computed(() => weekOf(monday.value));
const range = computed(() => ({ from: monday.value, to: addDays(monday.value, 6) }));
const log = useModelRange(FoodDay, range, readFoodRange);
const planned = useModelRange(MealPlan, range, MealPlanOperations.index);
const suggestions = computed(() => {
  const menu = new FoodJournal(d.value).menu(true);
  const result = new Map();

  for (const plan of planned.data.value ?? []) {
    const food = menu.get(FoodDay.itemKey(plan.item));

    if (!food) continue;
    for (const day of plan.days) {
      if (day.status !== "planned" || !days.value.includes(day.date)) continue;
      if (!result.has(day.date)) result.set(day.date, []);
      result.get(day.date).push({ plan, day, name: food.name });
    }
  }

  return result;
});
const journals = useModelRange(Journal, computed(() => ({ ...range.value, food: true })),
  readJournalRange);
const error = computed(() => log.error.value || journals.error.value
  || planned.error.value);

function retry() {
  if (log.error.value) log.retry();
  if (planned.error.value) planned.retry();
  if (journals.error.value) journals.retry();
}

const short = date => formatDate(date, { day: "numeric", month: "short", timeZone: "UTC" });
const step = n => { monday.value = n ? addDays(monday.value, 7 * n) : weekOf(d.value.today)[0]; };

const training = computed(() => {
  const id = d.value.taskId;

  const task = taskStore.records.get(id);

  if (!task) return null;
  const done = taskStore.occurrences.filter(t => t.taskId === id && t.isDone);

  return { name: task.name, days: new Set(done.map(t => t.doneOn)) };
});
const journal = computed(() => new FoodJournal({
  ...d.value, log: log.data.value, journals: journals.data.value,
  courses: courses.value, task: training.value,
}));
const rows = computed(() => journal.value.week(days.value).map(r => ({
  ...r,
  label: formatDate(r.date, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }),
  when: r.date === d.value.today ? "today" : "",
})));
const columns = computed(() => [
  { key: "label", label: t("food.journal.day"), class: "ui-food__day" },
  { key: "items", label: t("food.title"), class: "ui-food__items" },
  ...d.value.marks.map(m => ({
    key: `mark:${m.id}`, label: m.icon, align: "center", tip: m.name,
    mobileLabel: m.name, markId: m.id,
  })),
  ...journals.data.value.map((j, i) => ({
    key: `journal:${i}`, align: "center", i,
    label: j.lag ? t("food.journal.lagHeader", { name: j.name, days: j.lag }) : j.name,
    tip: j.lag ? t("food.journal.lagHint", { days: j.lag }, j.lag) : t("food.journal.sameDay"),
  })),
  ...(training.value
    ? [{ key: "trained", label: "🏋", align: "center", mobileLabel: training.value.name,
      tip: training.value.name }] : []),
  { key: "courses", label: "💊", align: "center", mobileLabel: t("food.journal.medicines"),
    tip: t("food.journal.medicinesOnDay") },
  { key: "note", label: t("common.fields.note"), class: "ui-food__note" },
]);

const openSettings = () => openWindow(MarksWindow, {
  marks: readMarks(),
  readRange: range => DiaryOperations.exportRows(range, {
    ...d.value, courses: courses.value, task: training.value,
  }),
});

// a write: a failure said (the page draws again from the files when one works)
const act = async (write) => {
  try { await write(); } catch (e) {
    console.error(e);
    say(t("common.status.saveFailed", { error: e.message }));
  }
};
</script>

<template>
  <div class="ui-food">
    <div class="ui-food__head ui-row ui-gap-m">
      <UiButton
        kind="nav"
        :title="t('food.week.previous')"
        class="ui-food__prev"
        @click="step(-1)"
      >‹</UiButton>
      <span class="ui-food__week">{{ short(days[0]) }} – {{ short(days[6]) }}</span>
      <UiButton
        kind="nav"
        mirrored
        :title="t('food.week.next')"
        class="ui-food__next"
        @click="step(1)"
      >‹</UiButton>
      <UiButton kind="chip" :title="t('food.week.current')" @click="step(0)">
        {{ t("common.dates.today") }}
      </UiButton>
      <span class="ui-grow" />
      <UiButton kind="text" :title="t('food.journal.trainingTask')" @click="act(pickTrainingTask)">
        🏋
      </UiButton>
      <UiButton
        kind="text"
        :title="t('food.journal.settings')"
        @click="act(openSettings)"
      >⚙</UiButton>
    </div>
    <UiFailed v-if="error" :text="error" @retry="retry" />
    <UiTable
      v-else-if="log.data.value && journals.data.value"
      class="ui-food__grid"
      sticky-header
      sticky-first-column
      mobile-cards
      :columns="columns"
      :rows="rows"
      bordered
      :row-key="r => r.date"
      :row-class="r => (r.when ? `ui-food__row--${r.when}` : null)"
    >
      <template #cell="{ row, col }">
        <template v-if="col.key === 'label'">{{ row.label }}</template>
        <div v-else-if="col.key === 'items'" class="ui-flex ui-wrap ui-gap-xs">
          <span v-for="f in row.items" :key="f.mealId" class="ui-food__item">
            <span
              v-if="f.kind === 'dish'"
              v-tip="t('food.journal.openDish')"
              class="ui-food__item-name"
              @click="openDish(f.id)"
            >🍲 {{ f.name }}{{ f.icons ? ` ${f.icons}` : "" }}</span>
            <span
              v-else
              v-tip="t('food.journal.editProduct')"
              class="ui-food__item-name"
              @click="act(() => editEaten(f.id))"
            >{{ f.name }}{{ f.icons ? ` ${f.icons}` : "" }}</span>
            <span class="ui-food__off" @click="act(() => removeEaten(row.date, f.mealId))">×</span>
          </span>
          <UiButton
            v-for="{ plan, day, name } in suggestions.get(row.date)"
            :key="day.id"
            kind="chip"
            :title="t('food.plan.eaten') + ' · ' + name"
            @click="act(() => MealPlanOperations.status(plan, day, 'eaten'))"
          >＋ {{ name }}</UiButton>
          <UiButton
            kind="add"
            :title="t('food.journal.addMeal')"
            @click="act(() => addEaten(row.date))"
          >＋</UiButton>
        </div>
        <span v-else-if="col.markId" class="ui-food__count">
          {{ row.counts[col.markId] || "" }}
        </span>
        <span
          v-else-if="col.key.startsWith('journal:') && row.journals[col.i].level !== null"
          v-tip="row.journals[col.i].reasons.join(', ')"
          class="ui-food__level"
        >{{ row.journals[col.i].level }}</span>
        <span v-else-if="col.key === 'trained'" class="ui-food__trained">
          <UiIcon v-if="row.trained" name="done" />
        </span>
        <template v-else-if="col.key === 'courses'">
          <span v-for="c in row.courses" :key="c.id" class="ui-row ui-gap-xs">
            <UiButton
              kind="text"
              :title="t('food.journal.openMedication')"
              class="ui-food__course"
              @click="openMeds"
            >💊</UiButton>
            <span
              v-for="m in c.meds"
              :key="m.code"
              v-tip="m.taken ? m.name : t('food.journal.notTaken', { name: m.name })"
              :class="['ui-food__med', { 'ui-food__med--not': !m.taken }]"
            >{{ m.code }}</span>
          </span>
        </template>
        <UiFieldText
          v-else-if="col.key === 'note'"
          kind="inline"
          :model-value="row.note"
          placeholder="…"
          @change="act(() => setFoodNote(row.date, $event.target.value, row.dayId, row.note))"
        />
      </template>
    </UiTable>
  </div>
</template>
