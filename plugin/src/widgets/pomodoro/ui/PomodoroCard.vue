<!-- Dashboard Pomodoro card and its refresh sources. -->
<script setup>
import { ref } from "vue";
import { Menu } from "obsidian";
import { modes } from "../lib/player.js";
import { usePomodoroStore } from "../model/store/pomodoro.js";
import UiWidget from "#/shared/ui/UiWidget.vue";
import PomodoroTimer from "./index.vue";

const store = usePomodoroStore();

const mini = ref(true);
const titles = { pomodoro: "Pomodoro", meditation: "Meditation", player: "Player" };

function menu(event) {
  const picker = new Menu();

  for (const mode of modes) {
    picker.addItem(item => item.setTitle(mode.icon + " " + mode.label)
      .setChecked(store.mode === mode.value).onClick(() => store.chooseMode(mode.value)));
  }

  const rect = event.currentTarget.getBoundingClientRect();
  picker.showAtPosition({ x: rect.left, y: rect.bottom });
}
</script>

<template>
  <UiWidget
    :card="{ title: 'Pomodoro' }"
    :load="store.loadSession"
    :follows="false"
  >
    <template #title="{ ready }">
      <button
        v-if="mini && ready"
        class="ui-pomodoro__title"
        type="button"
        title="Выбрать режим"
        aria-haspopup="menu"
        @click="menu"
      >{{ titles[store.mode] }} ▾</button>
      <template v-else>{{ titles[store.mode] }}</template>
    </template>
    <template #default="state"><PomodoroTimer :state="state" @size="mini = $event" /></template>
  </UiWidget>
</template>
