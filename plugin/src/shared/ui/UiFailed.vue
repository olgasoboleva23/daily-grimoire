<!-- a screen that couldn't draw: "⚠ couldn't draw: <why>" and retry (the parent's @retry loads
     again) -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

defineProps({ text: { type: String, required: true } });
defineEmits(["retry"]);
</script>

<template>
  <UiEmpty :text="t('app.status.drawFailed', { text })" mod="error" icon="⚠">
    <UiButton kind="chip" class="ui-empty__retry" @click="$emit('retry')">
      {{ t("common.actions.retry") }}
    </UiButton>
  </UiEmpty>
</template>
