<!-- a task's difficulty stars (in the area's colour), its text, its sticker (withIcon: the area's
     icon in front) -->
<script setup>
import { vTip } from "#/shared/ui/tooltip.js";
import { Task } from "../model/task.js";
import { computed } from "vue";

const props = defineProps({
  task: { type: Object, required: true },
  withIcon: { type: Boolean, default: false },
  tipIfClipped: Boolean,
});
const text = computed(() =>
  Task.daytimeMark(props.task.daytime) + (props.withIcon ? props.task.label : props.task.text));
</script>

<template>
  <span
    v-if="task.difficulty && task.difficulty !== 'none'"
    v-tip="'difficulty'"
    class="tag"
    :data-difficulty="task.difficulty"
  />
  <span v-if="tipIfClipped" v-tip.clipped="task.label">{{ text }}</span>
  <template v-else>{{ ` ${text} ` }}</template>
  <img
    v-if="task.sticker"
    class="ui-cal__sticker"
    :src="task.sticker"
    alt=""
  >
</template>
