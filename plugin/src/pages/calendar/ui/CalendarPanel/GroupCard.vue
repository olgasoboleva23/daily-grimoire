<script setup>
import { Platform } from "obsidian";
import UiFoldablePanel from "#/shared/ui/UiFoldablePanel/index.vue";

defineProps({
  title: { type: String, required: true },
  foldCount: { type: Number, default: null },
});
</script>

<template>
  <UiFoldablePanel
    v-if="Platform.isMobile && foldCount !== null"
    class="ui-cal__group-card"
    button-class="ui-cal__group"
    :title="title"
    :count="foldCount"
  >
    <slot />
  </UiFoldablePanel>
  <div v-else class="ui-cal__group-card">
    <div class="ui-cal__group">{{ title }}</div>
    <slot />
  </div>
</template>
