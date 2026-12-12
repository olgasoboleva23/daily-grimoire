<!-- 🛒 To the shopping list? (the recipes page's and a dish's window's 🛒): the dish, then a fixed
     table, a line a product (Buy, the product, its amount): the main ones ticked, an
     alternative's products under theirs (↳) unticked: tick what you'll cook with, untick what's
     at home, change an amount. Add puts the ticked ones on the list, each with the dish and its
     amount (productsToList), and says how many went on and how many were there already (those
     got the amount); nothing ticked: the notice, the window stays. Resolves { added, joined } -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldList from "#/shared/ui/UiFieldList/index.vue";
import { useWrite } from "#/shared/ui/Window/index.ts";
import { productsToList } from "../../scenario/productsToList.js";

// Omit archived products from the cart, keeping unknown ingredient IDs visible in older recipes.
const props = defineProps({
  dish: { type: Object, required: true },
  archived: { type: Set, required: true },
});
const emit = defineEmits(["done"]);

const COLUMNS = [
  { key: "on", name: tr("planning.market.buy"), title: "", narrow: true },
  { key: "name", name: tr("planning.market.product") },
  { key: "amount", name: tr("common.fields.amount"), wide: true },
];
const v = reactive({ lines: props.dish.ingredients.flatMap(i => [
  { item: i.item, on: true, name: i.name, amount: i.amount },
  ...i.alt.map(a => ({ item: a.item, on: false, name: `↳ ${a.name}`, amount: a.amount })),
]).filter(line => !props.archived.has(line.item)) });
const { busy, run } = useWrite(emit);

const add = () => run(async () => {
  const lines = v.lines.filter(l => l.on)
    .map(l => ({ item: l.item, amount: l.amount?.trim() ?? "", dish: props.dish.name }));

  if (!lines.length) return void say(tr("planning.market.cartEmpty"));
  const counts = await productsToList(lines);
  const { added, joined } = counts;
  const said = [
    added && tr("planning.market.cartAdded", { count: added }),
    joined && tr("planning.market.cartJoined", { count: joined }),
  ];

  say(`${said.filter(Boolean).join(", ") || tr("planning.market.cartAlreadyAdded")}`
    + (joined ? tr("planning.market.amountAdded") : ""));
  return counts;
});
</script>

<template>
  <UiWindow
    :title="tr('planning.market.confirmCart')"
    :submit="tr('common.actions.add')"
    :busy="busy"
    @submit="add"
  >
    <UiField :name="tr('planning.market.dish')" :text="dish.name" />
    <UiFieldList
      v-model="v.lines"
      :name="tr('common.fields.products')"
      :columns="COLUMNS"
      fixed
    >
      <template #on="{ group }">
        <input v-model="group.on" type="checkbox" :aria-label="tr('planning.market.buy')">
      </template>
      <template #name="{ group }">
        <span class="ui-field__label">{{ group.name }}</span>
      </template>
      <template #amount="{ group }">
        <UiFieldText v-model="group.amount" :placeholder="tr('planning.market.amountExample')" />
      </template>
    </UiFieldList>
  </UiWindow>
</template>
