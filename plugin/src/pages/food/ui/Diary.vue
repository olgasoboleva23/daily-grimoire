<!-- The food journal (block ui-food): a week, ‹ › to step it, today back; a row a day: what was
     eaten (a product: its name edits it; a dish 🍲: its name opens its window; × takes it off, ＋
     adds one: a fuzzy search of products and dishes, or a new one), the marks counted, each free
     journal's level after its lag (the reasons in the tip), 💊 the medication courses on that
     day, the day's note. ⚙ edits the marks -->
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
import { say } from "#/shared/ui/notice.js";
import { computed, inject, ref } from "vue";
import { Keymap } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiTable from "#/shared/ui/UiTable/index.vue";
import { openUi } from "#/shared/host/index.js";
import { vTip } from "#/shared/ui/tooltip.js";
import { addDays, dayLabel, weekOf } from "#/shared/lib/dates.js";
import { useModelRange } from "#/shared/db/useModelRange.js";
import { Journal, readJournalRange } from "#/entities/weight/index.js";
import { useTaskStore } from "#/entities/task/index.js";
import { FoodJournal } from "../model/foodJournal.js";
import UiFailed from "#/shared/ui/UiFailed.vue";
import {
  FoodDay, readFoodRange, readMarks, removeEaten, setFoodNote,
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
const journals = useModelRange(Journal, computed(() => ({ ...range.value, food: true })),
  readJournalRange);
const error = computed(() => log.error.value || journals.error.value);

function retry() {
  if (log.error.value) log.retry();
  if (journals.error.value) journals.retry();
}

const short = date => dayLabel(date).split(",")[0];
const step = n => { monday.value = n ? addDays(monday.value, 7 * n) : weekOf(d.value.today)[0]; };

const training = computed(() => {
  const id = d.value.taskId;

  if (!id) return null;
  const done = taskStore.tasks.filter(t => t.id === id && t.isDone);

  const name = taskStore.records.get(id)?.name ?? String(id);

  return { name, days: new Set(done.map(t => t.doneOn)) };
});
const journal = computed(() => new FoodJournal({
  ...d.value, log: log.data.value, journals: journals.data.value,
  courses: courses.value, task: training.value,
}));
const rows = computed(() => journal.value.week(days.value).map(r => ({
  ...r, label: dayLabel(r.date), when: r.date === d.value.today ? "today" : "",
})));
const columns = computed(() => [
  { key: "label", label: "День", class: "ui-food__day" },
  { key: "items", label: "Еда", class: "ui-food__items" },
  ...d.value.marks.map(m => ({
    key: `mark:${m.id}`, label: m.icon, align: "center", tip: m.name,
    mobileLabel: m.name, markId: m.id,
  })),
  ...journals.data.value.map((j, i) => ({
    key: `journal:${i}`, label: j.lag ? `${j.name} +${j.lag}д` : j.name, align: "center", i,
    tip: j.lag ? `уровень через ${j.lag} дн. после еды` : "уровень в тот же день",
  })),
  ...(training.value
    ? [{ key: "trained", label: "🏋", align: "center", mobileLabel: training.value.name,
      tip: training.value.name }] : []),
  { key: "courses", label: "💊", align: "center", mobileLabel: "Лекарства",
    tip: "курс лекарств в этот день" },
  { key: "note", label: "Заметка", class: "ui-food__note" },
]);

const editMarks = async () => openWindow(MarksWindow, { marks: await readMarks() });

// a write: a failure said (the page draws again from the files when one works)
const act = async (write) => {
  try { await write(); } catch (e) { console.error(e); say(`Not saved (${e.message})`); }
};
</script>

<template>
  <div class="ui-food">
    <div class="ui-food__head ui-row ui-gap-m">
      <UiButton
        kind="nav"
        title="previous week"
        class="ui-food__prev"
        @click="step(-1)"
      >‹</UiButton>
      <span class="ui-food__week">{{ short(days[0]) }} – {{ short(days[6]) }}</span>
      <UiButton
        kind="nav"
        mirrored
        title="next week"
        class="ui-food__next"
        @click="step(1)"
      >‹</UiButton>
      <UiButton kind="chip" title="this week" @click="step(0)">today</UiButton>
      <span class="ui-grow" />
      <UiButton kind="text" title="the training task" @click="act(pickTrainingTask)">
        🏋
      </UiButton>
      <UiButton kind="text" title="the marks" @click="act(editMarks)">⚙</UiButton>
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
              v-tip="'open the dish'"
              class="ui-food__item-name"
              @click="openDish(f.id)"
            >🍲 {{ f.name }}{{ f.icons ? ` ${f.icons}` : "" }}</span>
            <span
              v-else
              v-tip="'edit the product'"
              class="ui-food__item-name"
              @click="act(() => editEaten(f.id))"
            >{{ f.name }}{{ f.icons ? ` ${f.icons}` : "" }}</span>
            <span class="ui-food__off" @click="act(() => removeEaten(row.date, f.mealId))">×</span>
          </span>
          <UiButton
            kind="add"
            title="add what was eaten"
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
              title="open medication"
              class="ui-food__course"
              @click="openMeds"
            >💊</UiButton>
            <span
              v-for="m in c.meds"
              :key="m.code"
              v-tip="m.taken ? m.name : `${m.name}: не принято`"
              :class="['ui-food__med', { 'ui-food__med--not': !m.taken }]"
            >{{ m.code }}</span>
          </span>
        </template>
        <UiFieldText
          v-else-if="col.key === 'note'"
          kind="inline"
          :model-value="row.note"
          placeholder="…"
          @change="act(() => setFoodNote(row.date, $event.target.value, row.dayId))"
        />
      </template>
    </UiTable>
  </div>
</template>
