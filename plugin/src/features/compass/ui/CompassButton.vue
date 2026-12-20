<script setup>
import { t } from "#/shared/i18n/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
</script>

<template>
  <UiButton kind="text" :title="t('app.compass.title')" class="ui-compass-button">
    <span class="ui-compass__icon" />
  </UiButton>
</template>
