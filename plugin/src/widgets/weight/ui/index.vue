<!-- Weight: the last value and the change vs a week ago, a field for today, a 30-day line; the
     journal's pill shows a free journal (with more than one, a select under the pills picks it:
     this device remembers it): the selected day's level and reasons, bars over period days.
     A level saves the day at once, a reason too (once there's a level). The mode, the typed weight
     and the picks live here; WeightMode and BodyLogMode draw them. -->
<script setup>
// @ts-check
import { computed, ref, watch } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { confirm, openWindow } from "#/shared/ui/Window/index.ts";
import { app } from "#/shared/host/index.js";
import { logWeight, logBody, NewJournalWindow, removeJournal } from "#/entities/weight/index.js";
import WeightMode from "./WeightMode.vue";
import BodyLogMode from "./BodyLogMode.vue";
import { useCycleStore } from "#/entities/cycle/index.js";
import { WeightOverview } from "../model/weightOverview.js";

const props = defineProps({
  records: {
    type: /** @type {import("vue").PropType<ConstructorParameters<typeof WeightOverview>[0]>} */
      (Array), required: true,
  },
  journals: {
    type: /** @type {import("vue").PropType<ConstructorParameters<typeof WeightOverview>[1]>} */
      (Array), required: true,
  },
  day: { type: String, required: true },
  today: { type: String, required: true },
});
const cycleStore = useCycleStore();
const overview = computed(() =>
  new WeightOverview(props.records, props.journals, cycleStore.log, props.today, props.day));
const w = computed(() => overview.value.weight), logs = computed(() => overview.value.logs);
const mode = ref("weight");   // or "log"
const savedJournal = app.loadLocalStorage("ui-journal");
// TODO: remove the old j-prefixed device selection after clients have upgraded to v7.
const picked = ref(Number(String(savedJournal).replace(/^j/, "")));
const log = computed(() => logs.value.find(l => l.id === picked.value) ?? logs.value[0]);
const logging = computed(() => mode.value === "log" && !!log.value);

const kg = ref(/** @type {string | number} */ (""));
// cleared once saved, unless more was typed while it wrote
const save = async () => {
  const typed = kg.value;

  const row = props.records.find(entry => entry.date === props.today);

  if (await logWeight(typed, row?.id) && kg.value === typed) kg.value = "";
};

// a journal picked: shown, and remembered on this device
/** @param {number} id */
const pick = id => {
  picked.value = id;
  app.saveLocalStorage("ui-journal", id);
  mode.value = "log";
};

/** @param {Event} event */
const pickSelected = event => {
  const select = /** @type {HTMLSelectElement} */ (event.currentTarget);
  pick(Number(select.value));
};

// ＋ a new journal in its window: shown once the card loads it
const newJournal = async () => {
  const id = await openWindow(NewJournalWindow);

  if (typeof id === "number") pick(id);
};

// 🗑 a journal: ask before removing it from the list
/** @param {{ id: number, name: string }} journal */
const deleteJournal = async ({ id, name }) => {
  if (await confirm(`✦ Delete the journal «${name}»?`)) await removeJournal(id);
};

// Reload the picks when the journal, selected day or saved entry changes.
const level = ref(/** @type {number | null} */ (null));
const reasons = ref(/** @type {string[]} */ ([]));

const shown = () => log.value
  && `${log.value.id}|${log.value.day}|${JSON.stringify(log.value.now)}`;

watch(shown, () => {
  level.value = log.value?.now?.level ?? null;
  reasons.value = [...(log.value?.now?.reasons ?? [])];
}, { immediate: true });

// a level saves the day at once, a reason too once there's a level
const saveLog = () =>
  level.value === null ? null
    : logBody(log.value.id, level.value, reasons.value, log.value.day, log.value.now?.id);
</script>

<template>
  <div class="ui-weight">
    <div class="ui-weight__modes ui-flex ui-gap-s">
      <UiButton
        v-if="log"
        kind="toggle"
        :on="mode === 'weight'"
        @click="mode = 'weight'"
      >⚖️ weight</UiButton>
      <UiButton
        v-if="log"
        kind="toggle"
        :on="logging"
        @click="mode = 'log'"
      >{{ log.name }}</UiButton>
      <UiButton
        kind="add"
        title="new journal"
        class="ui-weight__new"
        @click="newJournal"
      >+</UiButton>
    </div>
    <select
      v-if="logging && logs.length > 1"
      class="ui-weight__journal"
      :value="log.id"
      @change="pickSelected"
    >
      <option v-for="l in logs" :key="l.id" :value="l.id">{{ l.name }}</option>
    </select>
    <BodyLogMode
      v-if="logging"
      v-model:level="level"
      v-model:reasons="reasons"
      :log="log"
      @save="saveLog"
      @delete="deleteJournal(log)"
    />
    <WeightMode
      v-else
      v-model="kg"
      :weight="w"
      @save="save"
    />
  </div>
</template>
