<!-- the dashboard's Finance card: this month's spent and income on one line, the Finance page a tap
     away -->
<script>
// Monthly spending and income for the dashboard.
import { money } from "#/shared/lib/format.js";
import { d } from "#/shared/i18n/index.js";
import { Ledger, loadLedger } from "#/entities/ledger/index.js";

export async function loadFinanceLine({ app }) {
  const { ledger, months, start } = await loadLedger(app);

  if (!months.length) return { empty: true };
  const { spent, income } = new Ledger(ledger[start]).totals;

  return {
    month: d(start + "-01", { month: "long", timeZone: "UTC" }),
    spent: money(spent),
    income: money(income),
  };
}
</script>

<script setup>
import { t } from "#/shared/i18n/index.js";
import UiWidget from "#/shared/ui/UiWidget.vue";
import { LEDGER } from "#/shared/config/index.js";
import { inject } from "vue";
import { Keymap } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openUi } from "#/shared/host/index.js";

const ui = inject("ui", null);
const open = e => ui ? ui.go("finance", {}, e)
  : openUi("finance", {}, Keymap.isModEvent(e));
</script>

<template>
  <UiWidget
    v-slot="{ data }"
    :load="loadFinanceLine"
    :watches="[`${LEDGER}/`]"
  >
    <div class="ui-fin__month">
      <div v-if="!data.empty">{{ data.month }}{{ t("widgets.finance.spentLabel") }}
        <b class="ui-fin__month-sum">{{ data.spent }}</b> {{ t("widgets.finance.incomeLabel") }}
        <b class="ui-fin__month-sum">{{ data.income }}</b></div>
      <UiButton kind="text" @click="open">{{ t("widgets.finance.open") }}</UiButton>
    </div>
  </UiWidget>
</template>
