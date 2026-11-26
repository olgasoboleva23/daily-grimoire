<!-- the dashboard's Finance card: this month's spent and income on one line, the Finance page a tap
     away -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadFinanceLine } from "../model/store/finance.js";
import { LEDGER, RULES } from "#/shared/config/index.js";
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
    :watches="[`${LEDGER}/`, RULES]"
  >
    <div class="ui-fin__month">
      <div v-if="!data.empty">{{ data.month }}: spent
        <b class="ui-fin__month-sum">{{ data.spent }}</b> · income
        <b class="ui-fin__month-sum">{{ data.income }}</b></div>
      <UiButton kind="text" @click="open">💰 open finance</UiButton>
    </div>
  </UiWidget>
</template>
