<!-- Instead of … (the dish form's Or on an ingredient's line): the products that can stand in for
     it, a table (Product: picked or edited through the dish form's `pick`, shown by its `show`;
     Amount), + one more, × one off. OK resolves the lines with a product ([{ item, amount }]);
     the dish form keeps them on the line, the dish's write saves them -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiFieldPick from "#/shared/ui/UiFieldPick/index.vue";
import IngredientRangeSwitch from "../IngredientRangeSwitch.vue";
import IngredientQuantity from "../IngredientQuantity.vue";
import IngredientUnit from "../IngredientUnit.vue";
import { completeAmount, editIngredient, saveIngredient } from "../ingredientFields.js";
import UiFieldList from "#/shared/ui/UiFieldList/index.vue";

const props = defineProps({
  item: { type: String, default: null },     // the ingredient's name (none picked yet: …)
  alt: { type: Array, default: () => [] },   // [{ item, amount }]
  pick: { type: Function, required: true },  // a line → its product's id (null: kept)
  show: { type: Function, required: true },  // a product's id → its name
});
const emit = defineEmits(["done"]);

const COLUMNS = [
  { key: "item", name: tr("planning.recipes.product"), wide: true },
  { key: "range", name: "", narrow: true },
  { key: "amount", name: tr("common.fields.amount"), wide: true },
  { key: "unit", name: tr("planning.recipes.unit") },
];
const v = reactive({ alt: props.alt.map(editIngredient) });

const ok = () => emit("done", v.alt.filter(line => line.item).map(saveIngredient));
</script>

<template>
  <UiWindow
    :title="tr('planning.recipes.insteadOf', { name: item ?? '…' })"
    :submit="tr('common.actions.ok')"
    :ready="v.alt.every(line => !line.item || completeAmount(line))"
    @submit="ok"
  >
    <UiFieldList v-model="v.alt" :name="tr('common.fields.products')" :columns="COLUMNS">
      <template #item="{ group }">
        <UiFieldPick v-model="group.item" :pick="() => pick(group)" :show="show" />
      </template>
      <template #range="{ group }">
        <IngredientRangeSwitch v-model="group.range" v-model:quantity="group.quantity" />
      </template>
      <template #amount="{ group }">
        <IngredientQuantity
          v-model="group.quantity"
          v-model:range="group.range"
          v-model:unit="group.unit"
        />
      </template>
      <template #unit="{ group }">
        <IngredientUnit v-model="group.unit" />
      </template>
    </UiFieldList>
  </UiWindow>
</template>
