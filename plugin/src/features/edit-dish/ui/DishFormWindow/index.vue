<!-- A dish's form, new or edit (opened by open.js): Name, the Ingredients (a table: Product, Or,
     Amount; + one more, × one off), Type (— none, or one of ⚙ Settings' dish types), Note (the
     recipe note: any note, or a new one from the recipe template). A line's product: none yet,
     the product search (+ new → New product); chosen, its Edit item window, its name read again.
     Or: the products that can stand in for it, in their own window (AlternativesWindow). Save
     greyed until a name and every line has a product. Resolves the dish's id (addDish; editDish
     against `before`: the dish as it was on disk when the window opened) -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import UiFieldPick from "#/shared/ui/UiFieldPick/index.vue";
import IngredientRangeSwitch from "../IngredientRangeSwitch.vue";
import IngredientQuantity from "../IngredientQuantity.vue";
import IngredientUnit from "../IngredientUnit.vue";
import { completeAmount, editIngredient, saveIngredient } from "../ingredientFields.js";
import UiFieldList from "#/shared/ui/UiFieldList/index.vue";
import { filled, groupsFilled, useWrite, openWindow } from "#/shared/ui/Window/index.ts";
import { readMarks } from "#/entities/food-log/index.js";
import { openEditItem, pickOrAddProduct, Product } from "#/entities/product/index.js";
import AlternativesWindow from "../AlternativesWindow/index.vue";
import { addDish, editDish } from "#/entities/dish/index.js";
import { noteName, pickRecipeNote } from "../pickRecipeNote.js";

const props = defineProps({
  id: { type: Number, default: null },            // edit: its id
  dish: { type: Object, default: () => ({}) },     // the record, or { name } for a new one
  before: { type: Object, default: null },         // edit: the record as read
  products: { type: Map, required: true },         // the food products' names by id
  types: { type: Array, required: true },          // [{ label, value }]: ⚙ Settings' dish types
});
const emit = defineEmits(["done"]);

const COLUMNS = [
  { key: "item", name: tr("planning.recipes.product"), wide: true },
  { key: "alt", name: tr("planning.recipes.or"), wide: true },
  { key: "range", name: "", narrow: true },
  { key: "amount", name: tr("common.fields.amount"), wide: true },
  { key: "unit", name: tr("planning.recipes.unit") },
];
const TYPES = [{ label: "—", value: "" }, ...props.types];
const names = reactive(new Map(props.products));
const d = props.dish;
const v = reactive({
  name: d.name ?? "",
  ingredients: (d.ingredients ?? []).map(({ alt, ...line }) => editIngredient({
    ...line, alt: Array.isArray(alt) ? alt.map(a => ({ ...a })) : [],
  })),
  type: props.types.some(t => t.value === d.type) ? d.type : "",
  link: d.link ?? "",
});
const ready = computed(() => filled(v.name) && groupsFilled(v.ingredients, ["item"])
  && v.ingredients.every(completeAmount));
const { busy, run } = useWrite(emit);

const show = id => names.get(id) ?? id;
const showAlt = alt => alt.map(a => show(a.item)).join(" + ");
const named = async id => {
  names.set(id, (await Product.find(id))?.name ?? id);
  return id;
};

// a line's product: chosen, its own Edit item window (its name read again after); none yet, the
// product search
async function product(line) {
  if (line.item) {
    await openEditItem(line.item, readMarks);
    return named(line.item);
  }

  const id = await pickOrAddProduct(readMarks);

  return id && !names.has(id) ? named(id) : id;
}

const alternatives = line => openWindow(AlternativesWindow, {
  item: line.item ? show(line.item) : null, alt: line.alt, pick: product, show,
});

const save = () => run(async () => {
  const fields = { ...v, ingredients: v.ingredients.map(saveIngredient) };

  if (!props.id) return addDish(fields);
  const offeredTypes = props.types.map(t => t.value);

  return await editDish(props.id, fields, { before: props.before, offeredTypes }) && props.id;
});
</script>

<template>
  <UiWindow
    :title="id ? tr('planning.recipes.editDish') : tr('planning.recipes.newDish')"
    :submit="tr('common.actions.save')"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <UiField :name="tr('common.fields.name')">
      <UiFieldText v-model="v.name" :placeholder="tr('planning.recipes.dishName')" />
    </UiField>
    <UiFieldList
      v-model="v.ingredients"
      :name="tr('common.fields.ingredients')"
      :columns="COLUMNS"
      :fresh="() => ({ alt: [] })"
    >
      <template #item="{ group }">
        <UiFieldPick v-model="group.item" :pick="() => product(group)" :show="show" />
      </template>
      <template #alt="{ group }">
        <UiFieldPick v-model="group.alt" :pick="() => alternatives(group)" :show="showAlt" />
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
    <UiField :name="tr('common.fields.type')">
      <UiFieldChoice v-model="v.type" :choices="TYPES" />
    </UiField>
    <UiField :name="tr('common.fields.note')">
      <UiFieldPick v-model="v.link" :pick="() => pickRecipeNote(v.name)" :show="noteName" />
    </UiField>
  </UiWindow>
</template>
