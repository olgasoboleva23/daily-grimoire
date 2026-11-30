<script setup>
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

const props = defineProps({ day: { type: String, required: true } });
const view = inject("calendar");
const pick = inject("pick");
const plan = computed(() => props.day >= view.ctx.today);
const done = computed(() => props.day <= view.ctx.today);
</script>

<template>
  <span class="ui-cal__pick-btns ui-row ui-gap-2xs">
    <UiButton
      v-if="plan"
      kind="text"
      class="ui-cal__pick-btn"
      :title="`Запланировать · ${day}`"
      @click.stop="pick.place(day, false)"
    >📅</UiButton>
    <UiButton
      v-if="done"
      kind="text"
      class="ui-cal__pick-btn"
      :title="`Выполнено · ${day}`"
      @click.stop="pick.place(day, true)"
    >✓</UiButton>
  </span>
</template>
