<script setup>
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
  const page = button.closest(".ui-view__page");

  if (!page) return;
  const scroll = pick.previewDay.value ? button.closest(".ui-cal") : page;

  scroll.scrollTop = 0;
  const firstDay = page.querySelector("[data-part=grid] [data-day]");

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
      Восстановить задачу на сегодня или на будущий день
    </span>
    <span v-else-if="pick.previewDay.value" class="ui-cal__pick-hint ui-grow">
      Выбери день, посмотри дела и нажми кнопку внизу.
    </span>
    <span v-else class="ui-cal__pick-hint ui-grow">
      Выбери день. Сегодня или позже — 📅 запланировать,
      в прошлом — <UiIcon name="done" /> отметить выполненной
    </span>
    <span class="ui-cal__pick-other">
      <UiButton kind="chip" tabindex="-1" aria-hidden="true">📅 Другая дата…</UiButton>
      <input
        type="date"
        :min="pick.restoring.value ? view.ctx.today : undefined"
        class="ui-cal__pick-date"
        aria-label="Другая дата"
        @click="open"
        @change="jump"
      >
    </span>
    <UiButton
      v-if="!pick.previewDay.value"
      ref="cancelButton"
      kind="chip"
      @click="pick.cancel"
    >Отмена</UiButton>
  </div>
</template>
