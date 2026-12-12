<!-- the small row: a ring, the time, the mode and stars, ▶; a click on the ring or the time opens
     the full ring -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed } from "vue";
import { usePomodoroStore } from "../model/store/pomodoro.js";
import { vTip } from "#/shared/ui/tooltip.js";
import PlayerLevel from "./PlayerLevel.vue";
import { ICON } from "./icon.js";
import PomodoroStars from "./PomodoroStars.vue";

const store = usePomodoroStore();

const player = computed(() => store.state.player);
defineProps({ shown: { type: Object, required: true } });
defineEmits(["toggle", "play", "gear"]);
</script>

<template>
  <div class="ui-pomodoro__mini">
    <!-- eslint-disable vue/no-v-html -- the icons are our own constant SVGs (icon.js) -->
    <div class="ui-pomodoro__mini-ring" :style="{ '--p': shown.p }" @click="$emit('toggle')">
      <PlayerLevel v-if="player" />
    </div>
    <div class="ui-pomodoro__mini-info ui-grow" @click="$emit('toggle')">
      <div class="ui-pomodoro__mini-time">{{ player ? store.track : shown.time }}</div>
      <PomodoroStars v-if="!player && !shown.meditation" :filled="shown.filled" :sets="shown.sets">
        <span class="ui-pomodoro__mini-mode">{{ shown.mode }}</span>
      </PomodoroStars>
      <span v-else class="ui-pomodoro__mini-mode">
        {{ player ? store.sourceLabel : shown.mode }}
      </span>
    </div>
    <button
      v-tip="t('widgets.timer.settings')"
      :aria-label="t('widgets.timer.settings')"
      class="ui-pomodoro__gear"
      @click="$emit('gear')"
      v-html="ICON.gear"
    />
    <button
      v-tip="(player ? store.state.playerOn : shown.running) ? t('widgets.timer.pause')
        : t('widgets.timer.start')"
      :aria-label="(player ? store.state.playerOn : shown.running) ? t('widgets.timer.pause')
        : t('widgets.timer.start')"
      :disabled="player && store.prefs.source === 'off'"
      class="ui-pomodoro__mini-play"
      @click="$emit('play')"
      v-html="(player ? store.state.playerOn : shown.running) ? ICON.pause : ICON.play"
    />
  </div>
</template>
