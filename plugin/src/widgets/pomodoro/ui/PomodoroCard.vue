<!-- Dashboard Pomodoro card and its refresh sources. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { ref } from "vue";
import { Menu } from "obsidian";
import { modes } from "../lib/player.js";
import { usePomodoroStore } from "../model/store/pomodoro.js";
import UiWidget from "#/shared/ui/UiWidget.vue";
import PomodoroTimer from "./index.vue";

const store = usePomodoroStore();

const mini = ref(true);
const titles = {
  pomodoro: t("widgets.timer.pomodoro"),
  meditation: t("widgets.timer.meditation"),
  player: t("widgets.timer.player"),
};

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
    :card="{ title: t('widgets.timer.pomodoro') }"
    :load="store.loadSession"
    :follows="false"
  >
    <template #title="{ ready }">
      <button
        v-if="mini && ready"
        class="ui-pomodoro__title"
        type="button"
        :title="t('widgets.timer.chooseMode')"
        aria-haspopup="menu"
        @click="menu"
      >{{ titles[store.mode] }} ▾</button>
      <template v-else>{{ titles[store.mode] }}</template>
    </template>
    <template #default="state"><PomodoroTimer :state="state" @size="mini = $event" /></template>
  </UiWidget>
</template>
