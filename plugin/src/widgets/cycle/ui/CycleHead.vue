<!-- the head: the day (in the period: highlighted; its MP in the tooltip, v-tip), its phase,
     the next start; a click folds or unfolds (@fold) -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { vTip } from "#/shared/ui/tooltip.js";

defineProps({ head: { type: Object, required: true }, open: { type: Boolean, required: true } });
defineEmits(["fold"]);
</script>

<template>
  <div
    v-tip:bottom="open ? t('widgets.cycle.fold') : t('widgets.cycle.show')"
    class="ui-cycle__head"
    @click="$emit('fold')"
  >
    <div
      v-tip="head.title"
      :class="['ui-cycle__day', { 'ui-cycle__day--period': head.period }]"
    >
      {{ t("widgets.cycle.day") }} {{ head.day }}
      <span class="ui-cycle__phase">· {{ head.phase }}</span>
    </div>
    <div class="ui-cycle__next">{{ t("widgets.cycle.next") }}{{ head.next }}, {{ head.when }}</div>
  </div>
</template>
