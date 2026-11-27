<!-- Celestial Market: the list by category, a round ✓ per item (the sparkle plays, then it's
     written as bought), what runs low soon, its purchase history and a link to supplies. 🗑 takes a
     line off unbought: shown on a row's hover (the phone: a tap on its name), UiDeleteButton (the
     first click arms it, the second one removes). The amounts the recipes put (🛒): one after
     the name, several a ⚖ count, each «dish — amount» in its tooltip and, on the tap, listed
     under the name -->
<script setup>
import { computed, inject, reactive, ref, watch } from "vue";
import { Keymap } from "obsidian";
import { openUi } from "#/shared/host/index.js";
import UiCard from "#/shared/ui/UiCard/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiMissing from "#/shared/ui/UiMissing.vue";
import UiGroupHeader from "#/shared/ui/UiGroupHeader.vue";
import { openHistory } from "#/shared/ui/Window/index.ts";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiDeleteButton from "#/shared/ui/UiDeleteButton/index.vue";
import { vTip } from "#/shared/ui/tooltip.js";
import {
  buyItem, Market, openEditItem, removeItem, useProductCatalogStore, useShoppingListStore,
} from "#/entities/product/index.js";
import { readMarks } from "#/entities/food-log/index.js";
import { addMarketItem } from "#/features/add-to-list/index.js";
import { settingsStore, MARKET_LIST } from "#/shared/config/index.js";
import { MarketOverview } from "../model/marketOverview.js";

const props = defineProps({ today: { type: String, required: true } });
const emit = defineEmits(["drawn"]);
const productCatalogStore = useProductCatalogStore();
const shoppingListStore = useShoppingListStore();
const overview = computed(() => {
  const market = new Market(shoppingListStore.entries, productCatalogStore.products);

  return new MarketOverview(market, props.today);
});
const ui = inject("ui", null);
const supplies = e => ui ? ui.go("supplies", {}, e)
  : openUi("supplies", {}, Keymap.isModEvent(e));
// rows being bought: sparkling from the click until the list no longer has them (written), or the
// write didn't happen (the entry changed meanwhile)
const bought = reactive(new Set());
const key = r => r.listId;

async function buy(r) {
  if (bought.has(key(r))) return;
  bought.add(key(r));
  await new Promise(done => setTimeout(done, 650));   // the sparkle first
  let written = false;

  try {
    written = await buyItem(r);
  } finally {
    if (!written) bought.delete(key(r));
  }
}

// 🗑 and the amounts' list: the row whose name was tapped (the phone has no hover)
const open = ref(null);
// a dish's need of a row's product: "Pilaf — 900 g", or the dish alone
const need = n => n.amount ? `${n.dish} — ${n.amount}` : n.dish;

// a row gone from the list lets go of its mark: back on the list later, it can be bought again
watch(overview, ({ groups }) => {
  const shown = new Set(groups.flatMap(g => g.rows.map(key)));

  for (const k of bought) if (!shown.has(k)) bought.delete(k);
  emit("drawn");
}, { flush: "post" });
</script>

<template>
  <UiCard :title="settingsStore.labels.market" :meta="['scroll']">
    <template #button>
      <UiButton
        kind="add"
        class="ui-card__add"
        title="add item"
        @click="addMarketItem"
      >+</UiButton>
    </template>
    <UiMissing v-if="overview.missing" :path="MARKET_LIST" />
    <div v-else class="ui-market">
      <div class="ui-market__list">
        <UiEmpty v-if="overview.empty" text="Merchant inventory cleared" />
        <template v-for="g in overview.groups" :key="g.label">
          <UiGroupHeader :label="g.label" :count="g.rows.length" />
          <div
            v-for="r in g.rows"
            :key="key(r)"
            class="ui-market__item ui-row ui-gap-l"
            :class="{
              'ui-market__item--bought': bought.has(key(r)),
              'ui-market__item--open': open === key(r),
            }"
          >
            <div class="ui-market__text ui-grow" @click="open = open === key(r) ? null : key(r)">
              {{ r.name }}
              <span
                v-if="r.needs?.length > 1"
                v-tip="r.needs.map(n => `• ${need(n)}`).join('\n')"
                class="ui-market__need"
              >⚖{{ r.needs.length }}</span>
              <span
                v-else-if="r.needs?.[0]?.amount"
                v-tip="need(r.needs[0])"
                class="ui-market__need"
              >{{ r.needs[0].amount }}</span>
              <ul v-if="open === key(r) && r.needs?.length" class="ui-market__needs">
                <li v-for="(n, k) in r.needs" :key="k">{{ need(n) }}</li>
              </ul>
            </div>
            <UiDeleteButton
              title="off the list"
              class="ui-market__del"
              @delete="removeItem(r)"
            />
            <UiButton v-if="r.id" title="edit item" @click="openEditItem(r.id, readMarks)">
              <span class="ui-pencil">✎</span>
            </UiButton>
            <UiButton
              kind="add"
              jump
              title="bought"
              @click="buy(r)"
            >
              <svg class="ui-market__tick" viewBox="0 0 40 26" aria-hidden="true">
                <path
                  d="M14 13.5l4 4 8-8.5"
                  fill="none"
                  stroke="#fff"
                  stroke-width="2.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </UiButton>
          </div>
        </template>
      </div>
      <div
        v-if="overview.soon"
        class="ui-market__soon"
      >⏳ running low soon: {{ overview.soon }}</div>
      <div class="ui-market__footer">
        <span>{{ overview.left }}</span>
        <UiButton
          kind="text"
          class="ui-market__link"
          @click="openHistory('Market history', overview.history)"
        >✦ history</UiButton>
        <UiButton kind="text" class="ui-market__link" @click="supplies">
          ✦ supplies
        </UiButton>
      </div>
    </div>
  </UiCard>
</template>
