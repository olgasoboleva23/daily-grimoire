<!-- Dashboard Market card and its refresh sources. -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadCelestialMarket } from "../model/store/market.js";
import { marketStore } from "#/entities/product/index.js";
import CelestialMarket from "./index.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { addMarketItem } from "#/features/add-to-list/index.js";
import { computed } from "vue";
import config, { themeLabels } from "#/shared/config/index.js";
import { taskStore } from "#/entities/task/index.js";

const title = computed(() => {
  void taskStore.version.value;
  return themeLabels(config.theme).market;
});
</script>

<template>
  <UiWidget
    :card="{ title, meta: ['scroll'] }"
    :load="loadCelestialMarket"
    :stores="[marketStore.version]"
  >
    <template #button>
      <UiButton
        kind="add"
        class="ui-card__add"
        title="add item"
        @click="addMarketItem"
      >+</UiButton>
    </template>
    <template #default="state"><CelestialMarket :state="state" /></template>
  </UiWidget>
</template>
