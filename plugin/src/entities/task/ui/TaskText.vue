<!-- a task's difficulty stars (in the area's colour), its text, its sticker (withIcon: the area's
     icon in front) -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { vTip } from "#/shared/ui/tooltip.js";
import { Task } from "../model/task.js";
import { computed } from "vue";

const props = defineProps({
  task: { type: Object, required: true },
  withIcon: { type: Boolean, default: false },
  tipIfClipped: Boolean,
  hideDaytime: Boolean,
});
const text = computed(() =>
  (props.hideDaytime ? "" : Task.daytimeMark(props.task.daytime))
  + (props.withIcon ? props.task.label : props.task.text));
</script>

<template>
  <span
    v-if="task.difficulty && task.difficulty !== 'none'"
    v-tip="t('common.fields.difficulty')"
    class="tag"
    :data-difficulty="task.difficulty"
  />
  <span v-if="tipIfClipped" v-tip.clipped="task.label" class="ui-task__name">{{ text }}</span>
  <template v-else>{{ ` ${text} ` }}</template>
  <img
    v-if="task.sticker"
    class="ui-cal__sticker"
    draggable="false"
    :src="task.sticker"
    alt=""
  >
</template>
