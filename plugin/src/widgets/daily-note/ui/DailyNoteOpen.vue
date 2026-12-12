<!-- "✦ Open": the day's note (made if it's missing) -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { Platform } from "obsidian";
import { ref } from "vue";
import { isMuted, toggleMute } from "#/shared/lib/sounds.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openDaily } from "./openDaily.js";

defineProps({ date: { type: String, default: null } });
const muted = ref(isMuted());
const mute = () => { toggleMute(); muted.value = isMuted(); };
</script>

<template>
  <div class="ui-row ui-gap-s">
    <UiButton
      kind="chip"
      :title="t('widgets.daily.sound')"
      :aria-pressed="muted"
      @click="mute"
    >
      {{ muted ? "🔇" : "🔊" }}
    </UiButton>
    <UiButton
      v-if="date"
      kind="pill"
      :title="t('widgets.daily.openNote')"
      @click="openDaily(date)"
    >
      {{ Platform.isMobile ? "✦" : t('widgets.daily.open') }}
    </UiButton>
  </div>
</template>
