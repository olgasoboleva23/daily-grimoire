<!-- A 🗑 that asks by itself (block ui-del, on a round UiButton): the first click arms it for 3 s
     (✓?, red, its tip «Click again to delete»), the second one emits `delete`; left alone, it
     goes back to 🗑. title: its tip at rest. A task's and a market line's 🗑 -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import UiConfirmButton from "../UiConfirmButton.vue";

defineProps({
  title: { type: String, default: () => t("common.actions.deleteHint") },
  label: { type: String, default: null },
});
defineEmits(["delete"]);
</script>

<template>
  <UiConfirmButton
    :title="title"
    :prompt="t('common.actions.deleteAgain')"
    class="ui-del"
    armed-class="ui-del--armed"
    @confirm="$emit('delete')"
  >
    <template #default="{ armed }">
      <template v-if="armed"><UiIcon name="done" />?</template>
      <template v-else>🗑</template>
      <small v-if="label">{{ armed ? t("common.actions.confirm") : label }}</small>
    </template>
  </UiConfirmButton>
</template>
