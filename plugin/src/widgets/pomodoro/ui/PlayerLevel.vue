<script setup>
import { usePomodoroStore } from "../model/store/pomodoro.js";

const store = usePomodoroStore();
</script>

<template>
  <span
    class="ui-pomodoro__level"
    :class="{ 'is-playing': store.state.status === 'playing' && store.state.volume > 0 }"
    aria-hidden="true"
  >
    <i v-for="n in 5" :key="n" />
  </span>
</template>
