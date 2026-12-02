<script setup>
import UiIcon from "#/shared/ui/UiIcon.vue";
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

const props = defineProps({ day: { type: String, required: true } });
const view = inject("calendar");
const pick = inject("pick");
const done = computed(() => props.day < view.ctx.today);
const title = computed(() => {
  if (pick.restoring.value) return `Восстановить · ${props.day}`;
  return `${done.value ? "Выполнено" : "Запланировать"} · ${props.day}`;
});
</script>

<template>
  <UiButton
    kind="text"
    class="ui-cal__pick-btn"
    :title="title"
    :disabled="pick.restoring.value && done"
    @click.stop="pick.place(day)"
  >
    <UiIcon v-if="done && !pick.restoring.value" name="done" />
    <template v-else-if="!done">📅</template>
  </UiButton>
</template>
