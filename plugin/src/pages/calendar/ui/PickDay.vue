<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../lib/calendarDate.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

const props = defineProps({ day: { type: String, required: true } });
const view = inject("calendar");
const pick = inject("pick");
const done = computed(() => props.day < view.ctx.today);
const title = computed(() => {
  const date = calendarDate(props.day);

  if (pick.previewDay.value) return tr("planning.calendar.viewDay", { date });
  if (pick.restoring.value) return tr("planning.calendar.restoreOn", { date });
  const action = tr(done.value ? "common.status.done" : "planning.calendar.schedule");

  return tr("planning.calendar.planOrComplete", { action, date });
});
</script>

<template>
  <UiButton
    kind="text"
    class="ui-cal__pick-btn"
    :title="title"
    :disabled="pick.restoring.value && done"
    :aria-pressed="pick.previewDay.value ? pick.previewDay.value === day : undefined"
    @click.stop="pick.choose(day)"
  >
    <UiIcon v-if="done && !pick.restoring.value" name="done" />
    <template v-else-if="!done">📅</template>
  </UiButton>
</template>
