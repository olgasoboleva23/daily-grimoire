<script setup>
import { computed } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { pendingTasks } from "./pending.js";

const props = defineProps({ taskKey: { type: String, default: null } });
const pending = computed(() => pendingTasks.get(props.taskKey));
const timing = computed(() => {
  const item = pending.value;

  if (!item) return;
  return {
    "--ui-undo-duration": `${item.delay}ms`,
    "--ui-undo-offset": `${Math.min(0, item.end - Date.now() - item.delay)}ms`,
  };
});
</script>

<template>
  <div
    v-if="pending"
    class="ui-task-undo ui-row"
    :style="timing"
    :data-countdown="pending.seconds > 0 || undefined"
    @click.stop
  >
    <UiButton
      kind="chip"
      :title="pending.label"
      :aria-label="`Отменить: ${pending.label}`"
      :disabled="!pending.seconds"
      @click.stop="pending.cancel()"
    >{{ pending.seconds ? `${pending.seconds} с · Отменить` : "Сохраняется…" }}</UiButton>
  </div>
  <slot />
</template>
