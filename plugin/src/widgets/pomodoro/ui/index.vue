<!-- Each card keeps its own mini/ring toggle. -->
<script setup>
import { onBeforeMount, onBeforeUnmount, ref, watch } from "vue";
import YoutubeVideo from "./YoutubeVideo.vue";
import MusicRow from "./MusicRow.vue";
import { openWindow } from "#/shared/ui/Window/index.ts";
import { usePomodoroStore } from "../model/store/pomodoro.js";
import PomodoroWindow from "./PomodoroWindow/index.vue";
import PomodoroMini from "./PomodoroMini.vue";
import PomodoroRing from "./PomodoroRing.vue";

const pomodoroStore = usePomodoroStore();

const props = defineProps({ state: { type: Object, required: true } });
const { saved, current } = props.state.data;
const mini = ref(saved.mini ?? true);
const card = ref(null), youtube = ref(null);

const emit = defineEmits(["size"]);

watch(() => pomodoroStore.state.syncedLayout, layout => {
  mini.value = layout.mini;
  emit("size", mini.value);
});

function toggle() {
  mini.value = !mini.value;
  emit("size", mini.value);
  return pomodoroStore.saveMini(mini.value);
}

function play() {
  const saved = pomodoroStore.play();

  if (pomodoroStore.wantsMusic) youtube.value?.openPanel(card.value.ownerDocument.defaultView);
  return saved;
}

async function gear() {
  const settings = await openWindow(PomodoroWindow, { settings: pomodoroStore.settings });

  if (settings) await pomodoroStore.setSettings(settings);
}

onBeforeMount(() => { pomodoroStore.mountSession(saved, current); emit("size", mini.value); });
onBeforeUnmount(() => pomodoroStore.unmountSession());
</script>

<template>
  <div ref="card" :class="['ui-pomodoro', { 'ui-pomodoro--mini': mini }]">
    <PomodoroMini
      :shown="pomodoroStore.display"
      @gear="gear"
      @toggle="toggle"
      @play="play"
    />
    <PomodoroRing
      :shown="pomodoroStore.display"
      @toggle="toggle"
      @play="play"
      @reset="pomodoroStore.reset()"
      @skip="pomodoroStore.skip()"
      @gear="gear"
    />
    <MusicRow v-if="mini && pomodoroStore.state.status === 'error'" />
    <YoutubeVideo v-if="pomodoroStore.showVideo" ref="youtube" />
  </div>
</template>
