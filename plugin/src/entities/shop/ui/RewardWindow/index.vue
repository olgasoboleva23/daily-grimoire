<!-- Add or edit an offer in the shop. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { reactive } from "vue";
import { filled, useWrite } from "#/shared/ui/Window/index.ts";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiDeleteButton from "#/shared/ui/UiDeleteButton/index.vue";
import { addReward, saveReward, deleteReward } from "../../operation/shop.js";

const props = defineProps({
  id: { type: Number, default: null },
  before: { type: Object, default: null },
});
const emit = defineEmits(["done"]);
const values = reactive({ name: props.before?.name ?? "", cost: String(props.before?.cost ?? "") });
const { busy, run } = useWrite(emit);
const save = () => run(() => props.id
  ? saveReward(props.id, values, props.before) : addReward(values));
</script>

<template>
  <UiWindow
    :title="id ? t('widgets.shop.edit') : t('widgets.shop.new')"
    :submit="id ? t('common.actions.save') : t('common.actions.add')"
    :ready="filled(values.name) && filled(values.cost)"
    :busy="busy"
    @submit="save"
  >
    <UiField :name="t('common.fields.name')"><UiFieldText v-model="values.name" /></UiField>
    <UiField :name="t('widgets.shop.cost')">
      <UiFieldText v-model="values.cost" :placeholder="t('widgets.shop.coins')" />
    </UiField>
    <template #footer>
      <UiDeleteButton
        v-if="id"
        :title="t('widgets.shop.delete')"
        @delete="run(() => deleteReward(id, before))"
      />
    </template>
  </UiWindow>
</template>
