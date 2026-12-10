<script setup>
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted,
  ref, shallowRef, watch } from "vue";
import { Platform } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { say } from "#/shared/ui/notice.js";
import { panelOrigin, YoutubePanel } from "../lib/youtubePanel.js";
import { pomodoroStore as store } from "../model/store/pomodoro.js";
import { youtubeVideo } from "../lib/player.js";

// Only one visible card owns the official embed, including when Obsidian shows split panes.
const owner = Symbol("YouTube card"), slot = ref(null), frame = ref(null);
const visible = ref(false), active = ref(true), pageVisible = ref(true), ready = ref(false);
const panel = shallowRef(null);
let observer, timeout, handshake;
const origin = "https://www.youtube.com";
const video = computed(() => youtubeVideo(store.prefs.clips[store.prefs.clip]?.url));
const eligible = computed(() =>
  !!video.value && (!!panel.value || (visible.value && active.value && pageVisible.value)));
const owns = computed(() => store.state.videoOwner === owner);
const src = computed(() => {
  if (!video.value || !owns.value) return "";
  const { id, start } = video.value;
  const url = new URL("/embed/" + id, origin);
  const saved = store.videoPosition;
  url.searchParams.set("start", String(saved?.id === id ? saved.time : start));
  url.searchParams.set("enablejsapi", "1");
  url.searchParams.set("playsinline", "1");
  const embedOrigin = panel.value ? panelOrigin : slot.value.ownerDocument.location.origin;

  url.searchParams.set("origin", embedOrigin);
  return url.href;
});

function send(message) {
  if (panel.value) return panel.value.send(message);
  frame.value?.contentWindow?.postMessage(JSON.stringify(message), origin);
}

function closePanel(error) {
  panel.value?.close();
  panel.value = null;
  if (error) say("Не удалось открыть окно YouTube.");
}

function togglePanel() {
  if (panel.value) return closePanel();
  try {
    panel.value = new YoutubePanel(slot.value.ownerDocument.defaultView, receiveData, closePanel);
  } catch (error) { closePanel(error); }
}

function command(func, ...args) { send({ event: "command", func, args }); }

watch([eligible, () => store.state.videoOwner], () => {
  if (eligible.value && !store.state.videoOwner) store.state.videoOwner = owner;
  else if (!eligible.value && owns.value) release();
}, { immediate: true });

function clearTimers() { clearTimeout(timeout); clearInterval(handshake); }

function release() {
  clearTimers();
  if (owns.value) {
    store.state.videoOwner = null;
    store.state.status = "idle";
  }
}

function loading() {
  clearTimeout(timeout);
  store.state.status = "loading";
  timeout = setTimeout(() => {
    clearInterval(handshake);
    store.state.status = "error";
  }, 15000);
}

function syncPlay() {
  if (!ready.value || !owns.value) return;
  if (store.wantsMusic) loading();
  else {
    clearTimeout(timeout);
    store.state.status = "idle";
  }

  command(store.wantsMusic ? "playVideo" : "pauseVideo");
}

function volume() { if (ready.value && owns.value) command("setVolume", store.state.volume); }

watch(() => store.wantsMusic, syncPlay);
watch(() => store.state.volume, volume);
watch([src, owns, () => store.state.retryVideo], async () => {
  ready.value = false;
  clearTimers();
  if (!owns.value) return;
  loading();
  if (panel.value && await panel.value.load(src.value)) listen();
}, { flush: "sync" });

function listen() {
  if (!owns.value) return;
  const hello = () => send({ event: "listening", id: "daily-grimoire", channel: "widget" });
  hello();
  clearInterval(handshake);
  if (!ready.value) handshake = setInterval(hello, 500);
}

function receive(event) {
  if (!frame.value || event.origin !== origin || event.source !== frame.value.contentWindow) return;
  receiveData(event.data);
}

function receiveData(raw) {
  if (!owns.value) return;
  let data;

  try { data = JSON.parse(raw); } catch { return; }

  if (!data) return;
  if (!ready.value && (data.event === "onReady" || data.event === "initialDelivery")) {
    clearTimers();
    ready.value = true;
    store.state.status = "idle";
    for (const name of ["onStateChange", "onError", "onAutoplayBlocked"]) {
      command("addEventListener", name);
    }

    volume();
    syncPlay();
  }

  if (data.event === "infoDelivery" && data.info?.currentTime > 0) {
    store.videoPosition = { id: video.value.id, time: Math.floor(data.info.currentTime) };
  }

  if (data.event === "onError" || data.event === "onAutoplayBlocked") store.state.status = "error";
  if (data.event === "onStateChange") {
    const status = { 0: "idle", 1: "playing", 2: "idle", 3: "loading", 5: "idle" };

    if (data.info === 3) loading();
    else if (data.info in status) {
      clearTimeout(timeout);
      store.state.status = status[data.info];
    }

    if (data.info === 0) {
      store.videoPosition = null;
      if (store.state.player) store.state.playerOn = false;
    }

    if (data.info === 1 && !store.wantsMusic) command("pauseVideo");
  }
}

const visibility = () => { pageVisible.value = !slot.value.ownerDocument.hidden; };

let doc;
onMounted(() => {
  doc = slot.value.ownerDocument;
  pageVisible.value = !doc.hidden;
  doc.addEventListener("visibilitychange", visibility);
  doc.defaultView.addEventListener("message", receive);
  observer = new doc.defaultView.IntersectionObserver(([entry]) => {
    visible.value = entry.intersectionRatio > 0.5 && entry.boundingClientRect.width >= 200;
  }, { threshold: [0, 0.5, 0.51, 1] });
  observer.observe(slot.value);
});
onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; if (!panel.value) release(); });
onBeforeUnmount(() => {
  active.value = false;
  release();
  closePanel();
  observer?.disconnect();
  doc?.removeEventListener("visibilitychange", visibility);
  doc?.defaultView.removeEventListener("message", receive);
});
</script>

<template>
  <div ref="slot" class="ui-pomodoro__video">
    <iframe
      v-if="owns && !panel"
      :key="src + store.state.retryVideo"
      ref="frame"
      :src="src"
      :title="store.track"
      referrerpolicy="strict-origin-when-cross-origin"
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowfullscreen
      @load="listen"
    />
    <span v-else-if="panel">Видео в плавающем окне</span>
    <span v-else-if="visible && store.state.videoOwner">Видео открыто в другой карточке</span>
    <span v-else>{{ store.track }}</span>
  </div>
  <UiButton
    v-if="Platform.isMacOS && Platform.isDesktopApp && owns"
    kind="chip"
    @click="togglePanel"
  >{{ panel ? "Вернуть в карточку" : "Вынести плеер" }}</UiButton>
</template>
