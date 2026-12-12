<!-- A market item's window (opened by open.js). New product (the food page's + new product, the
     product search's): Name (prefilled with what was typed), a check per food mark; Add greyed
     until a name; resolves the new id (addProduct). Edit item (the market's and supplies' ✎, an
     eaten product, a dish's chosen product): Name, Category, the marks' checks only when it was
     food (`marks` is empty otherwise); Save greyed until a name and a category; resolves true
     (editProduct, against `before`: the record as it was on disk when it opened) -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import { filled, useWrite } from "#/shared/ui/Window/index.ts";
import { marketCats } from "../../lib/product.js";
import { addProduct, editProduct } from "../../operation/product.js";

const props = defineProps({
  name: { type: String, default: "" },        // new: the name typed in the search
  id: { type: Number, default: null },        // edit: its id
  before: { type: Object, default: null },    // edit: the record read from disk
  marks: { type: Array, default: () => [] },  // the food marks ({ tag, icon, name })
});
const emit = defineEmits(["done"]);

const CATEGORIES = marketCats.map(c => ({ label: c.label, value: c.type }));
const editing = !!props.id;
const was = props.before ?? {};
const v = reactive({
  name: editing ? was.name : props.name, type: was.type ?? null,
  checked: Object.fromEntries(props.marks.map(m => [m.id, (was.marks ?? []).includes(m.id)])),
});
const ready = computed(() => filled(v.name) && (!editing || filled(v.type)));
const { busy, run } = useWrite(emit);
const label = m => `${m.icon} ${m.name}`;

const save = () => run(() => {
  const marks = props.marks.filter(m => v.checked[m.id]).map(m => m.id);

  return editing
    ? editProduct(props.id, {
      name: v.name, type: v.type, marks: was.type === "food" ? marks : undefined,
    }, props.before)
    : addProduct({ name: v.name, marks });
});
</script>

<template>
  <UiWindow
    :title="editing ? tr('planning.market.editItem') : tr('planning.market.newProduct')"
    :submit="editing ? tr('common.actions.save') : tr('common.actions.add')"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <UiField :name="tr('common.fields.name')">
      <UiFieldText
        v-model="v.name"
        :placeholder="editing ? tr('planning.market.itemName') : tr('planning.market.productName')"
      />
    </UiField>
    <UiField v-if="editing" :name="tr('planning.market.category')">
      <UiFieldChoice v-model="v.type" :choices="CATEGORIES" />
    </UiField>
    <UiField
      v-for="m in marks"
      :key="m.id"
      :name="label(m)"
      description=""
      toggle
    >
      <input v-model="v.checked[m.id]" type="checkbox" :aria-label="label(m)">
    </UiField>
  </UiWindow>
</template>
