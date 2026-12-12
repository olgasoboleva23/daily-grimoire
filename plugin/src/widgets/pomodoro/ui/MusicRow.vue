<script setup>
import UiButton from "#/shared/ui/UiButton/index.vue";
import { usePomodoroStore } from "../model/store/pomodoro.js";
import PlayerLevel from "./PlayerLevel.vue";

const store = usePomodoroStore();
</script>

<template>
  <div class="ui-pomodoro__music ui-row ui-gap-m">
    <template v-if="store.state.status === 'error' && store.mode !== 'meditation'">
      <span role="status" class="ui-grow">Источник недоступен</span>
      <UiButton kind="pill" @click="store.retry()">Повторить</UiButton>
      <UiButton v-if="store.canStep" kind="pill" @click="store.step(1)">Следующий</UiButton>
    </template>
    <template v-else>
      <PlayerLevel />
      <span class="ui-grow">
        {{ store.state.status === 'loading' ? 'Подключение…' : store.track }}
      </span>
      <UiButton
        kind="text"
        :title="store.state.muted ? 'Включить звук' : 'Заглушить звук'"
        @click="store.toggleMute()"
      >
        {{ store.state.muted ? "🔇" : "🔊" }}
      </UiButton>
    </template>
  </div>
</template>
