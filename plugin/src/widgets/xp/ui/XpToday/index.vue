<!-- XP Today: the day's XP and aura, ↑/↓ against the 7-day average, the month as a heatmap -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed } from "vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { useTaskStore } from "#/entities/task/index.js";
import { XpToday } from "../../model/xpToday.js";

const taskStore = useTaskStore();

const props = defineProps({ day: { type: String, required: true } });
const data = computed(() => new XpToday(taskStore.occurrences, props.day));
</script>

<template>
  <UiCard :title="t('widgets.xp.today')">
    <div class="ui-xp">
      <div class="ui-xp__header ui-flex ui-between">
        <div class="ui-xp__aura">
          <span class="ui-xp__icon" aria-hidden="true">🔮</span>
          {{ data.aura }} • {{ data.todayXP }} {{ t("common.fields.xp") }}
        </div>
        <div>{{ data.trend }} {{ t("widgets.xp.sevenDays") }}</div>
      </div>
      <div class="ui-xp__grid">
        <div
          v-for="(v, i) in data.vals"
          :key="i"
          :class="`ui-xp__cell ui-xp__cell--v${v}`"
        />
      </div>
      <div class="ui-xp__legend">
        <div
          v-for="l in data.legend"
          :key="l.cls"
          class="ui-xp__legend-item"
          :data-tip="l.name"
        >
          <span :class="`ui-xp__swatch ui-xp__swatch--${l.cls}`" />{{ l.max }}
        </div>
      </div>
    </div>
  </UiCard>
</template>
