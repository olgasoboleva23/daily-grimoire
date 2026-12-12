<!-- A project's status pill: a dot in the status's colour, the word (idea / active / paused /
     done); in the list as it is, on a project's page inside the button that opens the menu -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";

defineProps({ status: { type: String, required: true } });
</script>

<template>
  <span :class="['ui-status', `ui-status--${status}`]">{{
    tr(`planning.projects.status.${status}`) }}</span>
</template>
