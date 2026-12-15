<script setup>
import { t } from "#/shared/i18n/index.js";
import UiButton from "./UiButton/index.vue";
import UiField from "./UiField/index.vue";

const ids = defineModel({ type: Array, required: true });
const props = defineProps({
  single: Boolean,
  name: { type: String, required: true },
  label: { type: Function, required: true },
  pick: { type: Function, required: true },
});

async function add() {
  const id = await props.pick(ids.value);

  if (id && !ids.value.includes(id)) ids.value = props.single ? [id] : [...ids.value, id];
}
</script>

<template>
  <UiField :name="name" class="ui-wrap">
    <div class="ui-col ui-gap-s">
      <div v-for="id in ids" :key="id" class="ui-row ui-between ui-gap-s">
        <span>{{ label(id) }}</span>
        <UiButton
          kind="text"
          :title="t('common.actions.unlink', { name: label(id) })"
          @click="ids = ids.filter(i => i !== id)"
        >×</UiButton>
      </div>
      <UiButton kind="pill" @click="add">{{ t("common.actions.chooseTask") }}</UiButton>
    </div>
  </UiField>
</template>
