<!-- Finance: a month's totals, categories against their budgets, the 6-month trend and the latest
     operations; ◀ ▶ step through the months (the shown one is this view's own; a reload keeps it
     while it's there). The shown month lives here; FinanceTotals, FinanceCategories, FinanceTrend,
     FinanceLatest draw it. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, ref } from "vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import FinanceTotals from "./FinanceTotals.vue";
import FinanceCategories from "./FinanceCategories.vue";
import FinanceTrend from "./FinanceTrend.vue";
import FinanceLatest from "./FinanceLatest.vue";

const props = defineProps({ state: { type: Object, required: true } });

const picked = ref(null);
const m = computed(() => {
  const { byMonth, start } = props.state.data;

  return byMonth?.[picked.value] ?? byMonth?.[start];
});
</script>

<template>
  <div class="ui-fin ui-col ui-gap-2xl">
    <UiEmpty
      v-if="state.data.empty"
      :text="t('widgets.finance.empty', { path: state.data.path })"
    />
    <template v-else>
      <div class="ui-fin__head ui-row ui-between ui-gap-m">
        <div class="ui-fin__title">{{ m.title }}</div>
        <div class="ui-fin__nav ui-flex ui-gap-xs">
          <button class="ui-fin__nav-btn" :disabled="!m.prev" @click="picked = m.prev">◀</button>
          <button class="ui-fin__nav-btn" :disabled="!m.next" @click="picked = m.next">▶</button>
        </div>
      </div>
      <FinanceTotals :totals="m.totals" />
      <div
        v-if="m.transfers"
        class="ui-fin__section"
      >
        {{ t("widgets.finance.transfers") }} {{ m.transfers }} {{ t("widgets.finance.excluded") }}
      </div>
      <FinanceCategories v-if="m.categories.length" :categories="m.categories" />
      <FinanceTrend v-if="m.trend.length" :trend="m.trend" />
      <FinanceLatest v-if="m.latest.length" :latest="m.latest" />
    </template>
  </div>
</template>
