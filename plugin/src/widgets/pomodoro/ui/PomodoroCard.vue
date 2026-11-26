<!-- Dashboard Pomodoro card and its refresh sources. -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadPomodoro } from "../model/store/pomodoro.js";
import PomodoroTimer from "./index.vue";
</script>

<template>
  <UiWidget
    v-slot="state"
    :card="{ title: 'Pomodoro' }"
    :load="loadPomodoro"
    :follows="false"
  >
    <PomodoroTimer :state="state" />
  </UiWidget>
</template>
