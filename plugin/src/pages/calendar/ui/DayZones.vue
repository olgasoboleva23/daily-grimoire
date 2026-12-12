<script setup>
import { calendarDate } from "../lib/calendarDate.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import { computed, inject } from "vue";
import { useDropZone } from "./drag.js";

const props = defineProps({ day: { type: String, required: true } });
const view = inject("calendar");
const done = computed(() => props.day < view.ctx.today);
const date = computed(() => calendarDate(props.day, { day: "numeric", month: "short" }));
const zone = useDropZone(view, () => props.day);
</script>

<template>
  <div
    class="ui-cal__zone ui-center ui-gap-xs"
    :class="[
      done ? 'ui-cal__zone--done' : 'ui-cal__zone--plan',
      { 'ui-cal__zone--over': zone.over },
    ]"
    @dragover="zone.enter"
    @dragleave="zone.leave"
    @drop="zone.drop"
  >
    <UiIcon v-if="done" name="done" />
    <template v-else>📅</template>
    {{ date }}
  </div>
</template>
