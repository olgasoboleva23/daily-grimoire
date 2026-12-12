<!-- a widget whose note isn't there: "✦ Create 00 System/Data/Goals.md" -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";

defineProps({ path: { type: String, required: true } });
</script>

<template>
  <UiEmpty :text="t('common.actions.createAt', { path })" />
</template>
