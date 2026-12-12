<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed } from "vue";
import { pages } from "#/shared/config/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import UiCard from "#/shared/ui/UiCard/index.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiGroupHeader from "#/shared/ui/UiGroupHeader.vue";
import { runsLow } from "#/features/add-to-list/index.js";
import { readMarks } from "#/entities/food-log/index.js";
import {
  Market, openEditItem, useProductCatalogStore, useShoppingListStore,
} from "#/entities/product/index.js";
import { SupplyList } from "../model/supplyList.js";

const productCatalogStore = useProductCatalogStore();
const shoppingListStore = useShoppingListStore();
const groups = computed(() => {
  const market = new Market(shoppingListStore.entries, productCatalogStore.products);

  return new SupplyList(market, todayYmd()).groups;
});
</script>

<template>
  <div class="ui-view__page markdown-preview-view markdown-rendered dashboard">
    <h2>{{ pages.supplies.title }}</h2>
    <UiCard :meta="['hero']">
      <div class="ui-supplies">
        <UiEmpty v-if="!groups.length" :text="t('widgets.supplies.empty')" />
        <template v-for="g in groups" :key="g.label">
          <UiGroupHeader :label="g.label" />
          <div
            v-for="r in g.rows"
            :key="r.id ?? r.name"
            :class="['ui-supplies__row ui-row ui-gap-l', { 'ui-supplies__row--due': r.due }]"
          >
            <span class="ui-supplies__name ui-grow">{{ r.name }}</span>
            <span class="ui-supplies__info">{{ r.info }}</span>
            <UiButton
              v-if="r.id"
              :title="t('widgets.market.editItem')"
              @click="openEditItem(r.id, readMarks)"
            >
              <span class="ui-pencil">✎</span>
            </UiButton>
            <UiButton
              v-if="!r.listed"
              kind="pill"
              @click="runsLow(r.name, r.type, r.id)"
            >{{ t("widgets.supplies.runningLow") }}</UiButton>
          </div>
        </template>
      </div>
    </UiCard>
  </div>
</template>
