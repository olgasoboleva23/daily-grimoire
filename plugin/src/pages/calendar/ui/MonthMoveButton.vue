<script setup>
import { inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";

defineProps({ task: { type: Object, required: true } });
const monthMove = inject("monthMove");
</script>

<template>
  <UiButton kind="text" title="Перенести" @click.stop="monthMove = task">Перенести</UiButton>
</template>
