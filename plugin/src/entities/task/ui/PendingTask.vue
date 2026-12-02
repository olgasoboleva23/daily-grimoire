<script setup>
import { computed } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { pendingTasks } from "./pending.js";

const props = defineProps({ taskKey: { type: String, default: null } });
const pending = computed(() => pendingTasks.get(props.taskKey));
</script>

<template>
  <div v-if="pending" class="ui-task-undo ui-row" @click.stop>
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
