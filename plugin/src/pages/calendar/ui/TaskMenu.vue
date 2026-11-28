<script setup>
import { ref } from "vue";
import { Platform } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";

const open = ref(false);
</script>

<template>
  <UiButton
    v-if="Platform.isMobile"
    title="Task actions"
    :aria-expanded="open"
    @click="open = !open"
  >⋯</UiButton>
  <div v-if="open || !Platform.isMobile" class="ui-task__btns ui-task__actions">
    <slot />
  </div>
</template>
