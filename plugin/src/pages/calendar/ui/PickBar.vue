<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import { inject, onMounted, ref } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

const pick = inject("pick");
const view = inject("calendar");
const movingTask = inject("movingTask");
const bar = ref(null), cancelButton = ref(null);

onMounted(() => {
  const button = cancelButton.value?.$el ?? bar.value;

  if (!button) return;
  button.focus({ preventScroll: true });
  const page = view.page;

  if (!page) return;
  const scroll = pick.previewDay.value ? view.calendarEl.value : page;

  scroll.scrollTop = 0;
  const firstDay = pick.firstDay;

  if (firstDay && firstDay.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom)
    bar.value.scrollIntoView({ block: "start" });
});

function open(e) {
  try {
    e.target.showPicker();
  } catch {
    return;
  }
}

function jump(e) {
  pick.jump(e.target.value);
  e.target.value = "";
}
</script>

<template>
  <div ref="bar" tabindex="-1" class="ui-cal__pick ui-row ui-wrap ui-gap-l">
    <span class="ui-cal__pick-task ui-row ui-gap-s" role="status">
      <span class="ui-cal__pick-mark" aria-hidden="true">↪</span>
      <span class="ui-cal__pick-name">{{ movingTask.text }}</span>
    </span>
    <span v-if="pick.restoring.value" class="ui-cal__pick-hint ui-grow">
      {{ tr("planning.calendar.restoreHint") }}
    </span>
    <span v-else-if="pick.previewDay.value" class="ui-cal__pick-hint ui-grow">
      {{ tr("planning.calendar.previewHint") }}
    </span>
    <span v-else class="ui-cal__pick-hint ui-grow">
      {{ tr("planning.calendar.pickSchedule") }}
      <UiIcon name="done" />
      {{ tr("planning.calendar.pickComplete") }}
    </span>
    <span class="ui-cal__pick-other">
      <UiButton kind="chip" tabindex="-1" aria-hidden="true">
        {{ tr("planning.calendar.otherDateButton") }}
      </UiButton>
      <input
        type="date"
        :min="pick.restoring.value ? view.ctx.today : undefined"
        class="ui-cal__pick-date"
        :aria-label="tr('planning.calendar.otherDate')"
        @click="open"
        @change="jump"
      >
    </span>
    <UiButton
      v-if="!pick.previewDay.value"
      ref="cancelButton"
      kind="chip"
      @click="pick.cancel"
    >{{ tr("common.actions.cancel") }}</UiButton>
  </div>
</template>
