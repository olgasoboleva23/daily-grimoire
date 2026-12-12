<script setup>
import { t } from "#/shared/i18n/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { usePomodoroStore } from "../model/store/pomodoro.js";
import PlayerLevel from "./PlayerLevel.vue";

const store = usePomodoroStore();
</script>

<template>
  <div class="ui-pomodoro__music ui-row ui-gap-m">
    <template v-if="store.state.status === 'error' && store.mode !== 'meditation'">
      <span role="status" class="ui-grow">{{ t("widgets.music.unavailable") }}</span>
      <UiButton kind="pill" @click="store.retry()">{{ t("common.actions.retry") }}</UiButton>
      <UiButton
        v-if="store.canStep"
        kind="pill"
        @click="store.step(1)"
      >{{ t("widgets.music.next") }}</UiButton>
    </template>
    <template v-else>
      <PlayerLevel />
      <span class="ui-grow">
        {{ store.state.status === 'loading' ? t('widgets.music.connecting') : store.track }}
      </span>
      <UiButton
        kind="text"
        :title="store.state.muted ? t('widgets.music.unmute') : t('widgets.music.mute')"
        @click="store.toggleMute()"
      >
        {{ store.state.muted ? "🔇" : "🔊" }}
      </UiButton>
    </template>
  </div>
</template>
