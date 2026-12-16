<script setup>
import { ref } from "vue";
import { Platform } from "obsidian";
import { t } from "#/shared/i18n/index.js";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";

defineProps({ stickers: { type: Array, required: true } });
defineEmits(["done"]);
const name = ref(""), path = ref(null);
</script>

<template>
  <UiWindow
    :title="t('planning.tasks.newStep')"
    :submit="t('common.actions.add')"
    :ready="!!name.trim()"
    @submit="$emit('done', { name: name.trim(), sticker: path ? { path } : null })"
  >
    <UiField :name="t('common.fields.name')">
      <UiFieldText v-model="name" />
    </UiField>
    <UiField :name="t('planning.tasks.sticker')">
      <UiFieldChoice v-model="path" :choices="stickers" :preview-images="!Platform.isMobile" />
    </UiField>
    <template #footer>
      <button type="button" @click="$emit('done', null)">{{ t("common.actions.cancel") }}</button>
    </template>
  </UiWindow>
</template>
