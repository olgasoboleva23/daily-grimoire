<!-- the full ring: ↺ ▶ ⏭ around the time (a click on it folds back to the small row), the mode and
     session, the stars (not for a meditation), 🧘 / 🍅 (the mode), the lengths and ⚙ -->
<script setup>
import { Platform } from "obsidian";
import { computed } from "vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { pomodoroStore as store } from "../model/store/pomodoro.js";
import { modes } from "../lib/player.js";
import MusicRow from "./MusicRow.vue";
import PlayerLevel from "./PlayerLevel.vue";
import { ICON } from "./icon.js";
import PomodoroStars from "./PomodoroStars.vue";
import { vTip } from "#/shared/ui/tooltip.js";

const player = computed(() => !Platform.isMobile && store.state.player);
defineProps({ shown: { type: Object, required: true } });
defineEmits(["toggle", "play", "reset", "skip", "gear", "mode"]);
</script>

<template>
  <div class="ui-pomodoro__body">
    <!-- eslint-disable vue/no-v-html -- the icons are our own constant SVGs (icon.js) -->
    <div class="ui-pomodoro__ring" :style="{ '--p': shown.p }">
      <div class="ui-pomodoro__wing ui-pomodoro__wing--left" />
      <div class="ui-pomodoro__wing ui-pomodoro__wing--right" />
      <div class="ui-pomodoro__top-star" v-html="ICON.star" />
      <div class="ui-pomodoro__time" @click="$emit('toggle')">
        <PlayerLevel v-if="player" /><template v-else>{{ shown.time }}</template>
      </div>
      <div class="ui-pomodoro__controls ui-center ui-gap-xl">
        <button
          v-tip="player ? 'Предыдущая запись' : 'Сбросить таймер'"
          class="ui-pomodoro__btn ui-pomodoro__btn--reset"
          :aria-label="player ? 'Предыдущая запись' : 'Сбросить таймер'"
          :disabled="player && !store.canStep"
          :class="{ 'ui-pomodoro__prev': player }"
          @click="player ? store.step(-1) : $emit('reset')"
          v-html="player ? ICON.skip : ICON.reset"
        />
        <button
          v-tip="(player ? store.state.playerOn : shown.running) ? 'Пауза' : 'Старт'"
          class="ui-pomodoro__btn ui-pomodoro__btn--play"
          :aria-label="(player ? store.state.playerOn : shown.running) ? 'Пауза' : 'Старт'"
          :disabled="player && store.prefs.source === 'off'"
          @click="$emit('play')"
          v-html="(player ? store.state.playerOn : shown.running) ? ICON.pause : ICON.play"
        />
        <button
          v-tip="player ? 'Следующая запись' : 'Следующий интервал'"
          class="ui-pomodoro__btn ui-pomodoro__btn--skip"
          :aria-label="player ? 'Следующая запись' : 'Следующий интервал'"
          :disabled="player && !store.canStep"
          @click="player ? store.step(1) : $emit('skip')"
          v-html="ICON.skip"
        />
      </div>
    </div>
    <div class="ui-pomodoro__mode">
      <span class="ui-pomodoro__mode-text">{{ player ? store.track : shown.mode }}</span>
      <span class="ui-pomodoro__session">{{ player ? store.sourceLabel : shown.session }}</span>
    </div>
    <PomodoroStars v-if="!player && !shown.meditation" :filled="shown.filled" :sets="shown.sets" />
    <MusicRow v-if="!Platform.isMobile && (!player || store.state.status === 'error')" />
    <div class="ui-pomodoro__bottom ui-center ui-gap-m">
      <button
        v-if="Platform.isMobile"
        v-tip="shown.meditation ? 'pomodoro' : 'meditation'"
        class="ui-pomodoro__gear ui-pomodoro__mode-switch"
        @click="$emit('mode')"
      >{{ shown.meditation ? "🍅" : "🧘" }}</button>
      <UiFieldChoice
        v-else
        grouped
        label="Режим виджета"
        :choices="modes"
        :model-value="store.mode"
        @update:model-value="store.chooseMode($event)"
      />
      <UiButton
        v-if="player"
        kind="text"
        :title="store.state.muted ? 'Включить звук' : 'Заглушить звук'"
        @click="store.toggleMute()"
      >{{ store.state.muted ? "🔇" : "🔊" }}</UiButton>
      <span v-else class="ui-pomodoro__settings-info">{{ shown.lengths }}</span>
      <button
        v-tip="'Настройки Помодоро'"
        aria-label="Настройки Помодоро"
        class="ui-pomodoro__gear"
        @click="$emit('gear')"
        v-html="ICON.gear"
      />
    </div>
  </div>
</template>
