<!-- An empty message, with an optional action in the slot.
     onBackground uses UiCard to keep it readable directly on the page background. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import UiCard from "#/shared/ui/UiCard/index.vue";

defineProps({
  onBackground: { type: Boolean, default: false },
  text: { type: String, default: () => t("common.status.empty") },
  mod: { type: String, default: null },
  icon: { type: String, default: "✦" },
});
</script>

<template>
  <component
    :is="onBackground ? UiCard : 'div'"
    :meta="onBackground ? ['hero'] : undefined"
    class="ui-empty ui-text-center"
    :class="mod && `ui-empty--${mod}`"
  >{{ icon }} {{ text }}<slot /></component>
</template>
