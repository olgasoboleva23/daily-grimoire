<script setup>
import { inject, onMounted, ref } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

const pick = inject("pick");
const movingTask = inject("movingTask");
const cancelButton = ref(null), picker = ref(null);

onMounted(() => {
  const button = cancelButton.value?.$el;

  if (!button) return;
  button.focus({ preventScroll: true });
  const page = button.closest(".ui-view__page");

  if (!page) return;
  page.scrollTop = 0;
  const firstDay = page.querySelector("[data-part=grid] [data-day]");

  if (firstDay && firstDay.getBoundingClientRect().bottom > page.getBoundingClientRect().bottom)
    button.parentElement.scrollIntoView({ block: "start" });
});

function jump(e) {
  pick.jump(e.target.value);
  e.target.value = "";
}
</script>

<template>
  <div class="ui-cal__pick ui-row ui-wrap ui-gap-l">
    <span class="ui-cal__pick-task ui-row ui-gap-s" role="status">
      <span class="ui-cal__pick-mark" aria-hidden="true">↪</span>
      <span class="ui-cal__pick-name">{{ movingTask.text }}</span>
    </span>
    <span class="ui-cal__pick-hint ui-grow">выбери день: 📅 запланировать · ✓ выполнено</span>
    <UiButton kind="chip" @click="picker.showPicker()">📅 Другая дата…</UiButton>
    <UiButton ref="cancelButton" kind="chip" @click="pick.cancel">Отмена</UiButton>
    <input
      ref="picker"
      type="date"
      class="ui-cal__pick-date"
      tabindex="-1"
      aria-hidden="true"
      @change="jump"
    >
  </div>
</template>
