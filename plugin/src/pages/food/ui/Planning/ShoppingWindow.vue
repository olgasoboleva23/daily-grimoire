<script setup>
import { computed, ref } from "vue";
import { t } from "#/shared/i18n/index.js";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import { useWrite } from "#/shared/ui/Window/index.ts";
import { say } from "#/shared/ui/notice.js";
import { writeShoppingList } from "#/entities/product/index.js";

const props = defineProps({ products: { type: Array, required: true } });
const emit = defineEmits(["done"]);
const { busy, run } = useWrite(emit);
const selected = ref(props.products.filter(p => !p.listed).map(p => p.item));
const checked = computed(() => props.products.filter(p => selected.value.includes(p.item)));

function add() {
  return run(async () => {
    const result = await writeShoppingList(checked.value.flatMap(p => p.requests));

    if (!result.added && !result.joined) say(t("planning.market.cartAlreadyAdded"));
    return result;
  });
}
</script>

<template>
  <UiWindow
    :title="t('planning.market.confirmCart')"
    :submit="t('food.plan.harvest') + ' · ' + checked.length"
    :ready="checked.length > 0"
    :busy="busy"
    @submit="add"
  >
    <UiField
      v-for="p in products"
      :key="p.item"
      :name="p.name"
      :description="p.sources"
    >
      <span>{{ p.amount }}</span>
      <input
        v-model="selected"
        type="checkbox"
        :value="p.item"
        :aria-label="p.name"
      >
    </UiField>
  </UiWindow>
</template>
