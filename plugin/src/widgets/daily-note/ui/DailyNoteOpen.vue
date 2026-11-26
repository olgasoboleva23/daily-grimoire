<!-- "✦ Open": the day's note (made if it's missing) -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadDailyNote } from "../model/store/dailyNote.js";
import { ref } from "vue";
import { isMuted, toggleMute } from "#/shared/lib/sounds.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openDaily } from "./openDaily.js";

const muted = ref(isMuted());
const mute = () => { toggleMute(); muted.value = isMuted(); };
</script>

<template>
  <UiWidget
    v-slot="{ data }"
    :load="loadDailyNote"
    :dataview="[]"
    :watches="[]"
  >
    <div class="ui-row ui-gap-s">
      <UiButton
        kind="chip"
        title="sounds on/off"
        :aria-pressed="muted"
        @click="mute"
      >
        {{ muted ? "🔇" : "🔊" }}
      </UiButton>
      <UiButton
        v-if="data.date"
        kind="pill"
        title="open the day's note"
        @click="openDaily(data.date)"
      >
        {{ data.text }}
      </UiButton>
    </div>
  </UiWidget>
</template>
