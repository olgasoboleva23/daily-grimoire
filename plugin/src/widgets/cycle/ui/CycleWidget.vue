<!-- Cycle: the day and the next start; unfolded, the cycles as rows of day pills or their lengths
     as columns. The fold (kept per device) and the days / stats tab live here; CycleHead,
     CycleRows, CycleStats draw. -->
<script setup>
import { t, tm } from "#/shared/i18n/index.js";
import { computed, ref } from "vue";
import { app } from "#/shared/host/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiMissing from "#/shared/ui/UiMissing.vue";
import CycleDateWindow from "./CycleDateWindow.vue";
import { openWindow, openHistory } from "#/shared/ui/Window/index.ts";
import { DATABASE } from "#/shared/config/index.js";
import { markDay, useCycleStore } from "#/entities/cycle/index.js";
import CycleHead from "./CycleHead.vue";
import CycleRows from "./CycleRows.vue";
import CycleStats from "./CycleStats.vue";

const props = defineProps({ state: { type: Object, required: true } });

const cycleStore = useCycleStore();
const d = computed(() => props.state.data);
const tab = ref("days");   // or "stats"

// folded unless opened on this device
const open = ref(app.loadLocalStorage("winx-cycle-open") === "1");
const fold = () => {
  open.value = !open.value;
  app.saveLocalStorage("winx-cycle-open", open.value ? "1" : null);
};

const folded = computed(() => !open.value && d.value.info);

const editDate = boundary => openWindow(CycleDateWindow, { boundary });
const markCycle = () => d.value.mark.kind === "end"
  ? editDate(d.value.mark) : markDay("start", d.value.day);

async function history() {
  const entry = await openHistory(t("widgets.cycle.history"), d.value.history, {
    editable: true,
    exportData: {
      name: "cycle",
      example: tm("widgets.cycle.exportExample"),
      fields: ({ date, kind }) => ({ date, kind }),
    },
  });

  if (entry) await editDate(entry);
}
</script>

<template>
  <div :class="['ui-cycle', { 'ui-cycle--folded': folded }]">
    <UiMissing v-if="cycleStore.log === null" :path="DATABASE" />
    <UiEmpty v-else-if="!d.info" :text="t('widgets.cycle.noData')" />
    <CycleHead
      v-else
      :head="d.head"
      :open="open"
      @fold="fold"
    />
    <template v-if="!folded && d.rows.length">
      <div class="ui-cycle__tabs ui-flex ui-gap-s">
        <UiButton
          kind="toggle"
          :on="tab === 'days'"
          @click="tab = 'days'"
        >{{ t("widgets.cycle.days") }}</UiButton>
        <UiButton
          kind="toggle"
          :on="tab === 'stats'"
          @click="tab = 'stats'"
        >{{ t("widgets.cycle.stats") }}</UiButton>
      </div>
      <CycleStats v-if="tab === 'stats'" :charts="d.charts" />
      <CycleRows v-else :rows="d.rows" />
    </template>
    <div class="ui-cycle__btns ui-flex ui-gap-m ui-wrap">
      <UiButton
        kind="pill"
        @click="markCycle"
      >{{ d.mark.text }}</UiButton>
      <UiButton kind="pill" @click="history">{{ t("widgets.cycle.dates") }}</UiButton>
    </div>
  </div>
</template>
