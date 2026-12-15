<!-- Level and XP: the level, total XP, progress to the next level; HP and MP bars, their reasons in
     the tooltip (v-tip) -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed } from "vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { useTaskStore } from "#/entities/task/index.js";
import { LevelToday } from "../../model/levelToday.js";
import { useCycleStore } from "#/entities/cycle/index.js";
import { vTip } from "#/shared/ui/tooltip.js";

const taskStore = useTaskStore();

const props = defineProps({
  day: { type: String, required: true },
  today: { type: String, required: true },
});
const cycleStore = useCycleStore();
const data = computed(() =>
  new LevelToday(taskStore.occurrences, props.day, props.today, cycleStore.log, cycleStore.period));
</script>

<template>
  <UiCard :title="t('widgets.xp.level')">
    <div class="ui-level ui-row ui-gap-3xl">
      <div class="ui-level__icon ui-center" />
      <div class="ui-level__body ui-grow ui-col ui-gap-xs">
        <div class="ui-level__text">
          {{ t("widgets.xp.levelLabel") }} {{ data.level }}
          | {{ t("widgets.xp.total") }} {{ data.total }}
        </div>
        <div class="ui-level__text">
          {{ t("widgets.xp.progress") }} {{ data.progress }}/{{ data.cost }}
        </div>
        <div class="ui-level__progress">
          <div class="ui-level__progress-fill" :style="`width:${data.fill}%`" />
        </div>
        <div class="ui-level__vitals">
          <div
            v-for="v in data.vitals"
            :key="v.name"
            v-tip="v.title"
            class="ui-level__vital ui-row ui-gap-s"
            :class="`ui-level__vital--${v.mod}`"
          >
            <b class="ui-level__vital-name">{{ v.name }}</b>
            <div class="ui-level__vital-bar ui-grow">
              <i class="ui-level__vital-fill" :style="`width: ${v.width}%`" />
            </div>
            <span class="ui-level__vital-value">{{ v.value }}/{{ v.max }}</span>
          </div>
        </div>
      </div>
    </div>
  </UiCard>
</template>
