<!-- The selected day's level and reasons are saved on click. Below them: the 30-day chart,
     ✦ list (the journal's history) and 🗑 (@delete). -->
<script setup>
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiChart from "#/shared/ui/UiChart/index.vue";
import { openHistory } from "#/shared/ui/Window/index.ts";
import { readJournalHistory } from "#/entities/weight/index.js";

const props = defineProps({ log: { type: Object, required: true } });
const emit = defineEmits(["save", "delete"]);
const level = defineModel("level", { type: Number, default: null });
const reasons = defineModel("reasons", { type: Array, default: () => [] });

async function history() {
  const { id, name } = props.log;
  const entries = await readJournalHistory(id);

  return openHistory(name, entries.map(({ date, level, reasons }) =>
    ({ date, value: [level, ...reasons].join(" · ") })));
}

// A level or reason saves the selected day immediately.
const set = n => { level.value = n; emit("save"); };

const pick = r => {
  const list = reasons.value;

  reasons.value = list.includes(r) ? list.filter(x => x !== r) : [...list, r];
  emit("save");
};
</script>

<template>
  <div class="ui-weight__log">
    <div class="ui-weight__log-row ui-flex ui-wrap ui-gap-s">
      <UiButton
        v-for="n in [0, 1, 2, 3]"
        :key="n"
        kind="toggle"
        :on="level === n"
        @click="set(n)"
      >{{ n }}</UiButton>
    </div>
    <div class="ui-weight__log-row ui-flex ui-wrap ui-gap-s">
      <UiButton
        v-for="r in log.reasons"
        :key="r"
        kind="toggle"
        :on="reasons.includes(r)"
        @click="pick(r)"
      >{{ r }}</UiButton>
    </div>
  </div>
  <UiChart :config="log.chart" />
  <div class="ui-row ui-gap-s">
    <UiButton
      kind="pill"
      class="ui-weight__list"
      @click="history"
    >✦ list</UiButton>
    <UiButton
      title="delete the journal"
      class="ui-weight__delete"
      @click="$emit('delete')"
    >🗑</UiButton>
  </div>
</template>
