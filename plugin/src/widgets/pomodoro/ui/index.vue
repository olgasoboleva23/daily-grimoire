<!-- Each card keeps its own mini/ring toggle. -->
<script setup>
import { onBeforeMount, onBeforeUnmount, ref } from "vue";
import { openWindow } from "#/shared/ui/Window/index.ts";
import { pomodoroStore } from "../model/store/pomodoro.js";
import PomodoroWindow from "./PomodoroWindow/index.vue";
import PomodoroMini from "./PomodoroMini.vue";
import PomodoroRing from "./PomodoroRing.vue";

const props = defineProps({ state: { type: Object, required: true } });
const { saved, current } = props.state.data;
const mini = ref(saved.mini ?? true);

function toggle() {
  mini.value = !mini.value;
  return pomodoroStore.saveMini(mini.value);
}

async function gear() {
  const settings = await openWindow(PomodoroWindow, { settings: pomodoroStore.settings });

  if (settings) await pomodoroStore.setSettings(settings);
}

onBeforeMount(() => pomodoroStore.mountSession(saved, current));
onBeforeUnmount(() => pomodoroStore.unmountSession());
</script>

<template>
  <div :class="['ui-pomodoro', { 'ui-pomodoro--mini': mini }]">
    <PomodoroMini :shown="pomodoroStore.display" @toggle="toggle" @play="pomodoroStore.play()" />
    <PomodoroRing
      :shown="pomodoroStore.display"
      @toggle="toggle"
      @play="pomodoroStore.play()"
      @reset="pomodoroStore.reset()"
      @skip="pomodoroStore.skip()"
      @gear="gear"
      @mode="pomodoroStore.switchMode()"
    />
  </div>
</template>
