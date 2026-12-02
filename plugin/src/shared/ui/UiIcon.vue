<script setup>
defineProps({ name: { type: String, required: true, validator: name => name === "done" } });
</script>

<template>
  <span v-if="name === 'done'" class="ui-done-mark">✓</span>
</template>
