<script setup>
import cloneDeep from "lodash/cloneDeep.js";
import { computed, inject, reactive, ref } from "vue";
import { isStreamUrl, playerSettings, sources, youtubeVideo } from "../../lib/player.js";
import { WINDOW } from "#/shared/ui/Window/index.ts";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import { MUSIC } from "../../lib/music.js";
import MediaLinkFields from "./MediaLinkFields.vue";

const props = defineProps({ settings: { type: Object, required: true } });
const emit = defineEmits(["done"]);

const frame = inject(WINDOW);

const MUSICS = [
  { label: "—", value: null },
  ...Object.entries(MUSIC).map(([value, label]) => ({ label, value })),
];
const stationLabels = {
  list: "Станция", add: "＋ Добавить станцию", name: "Название станции",
  url: "Прямая ссылка на аудиопоток", placeholder: "https://radio.example/stream",
  invalid: "Нужна ссылка HTTP или HTTPS",
};
const clipLabels = {
  list: "Сохранённые ссылки", add: "＋ Добавить ссылку", name: "Название записи",
  unnamed: "Новая ссылка", url: "Ссылка YouTube", placeholder: "https://youtu.be/…",
  invalid: "Нужна ссылка на видео YouTube",
};
const { focusMin, breakMin, meditationMin, music } = props.settings;
const v = reactive({ focusMin, breakMin, meditationMin, music: music ?? null });
const previousPlayer = playerSettings(props.settings.player);
const prefs = reactive(cloneDeep(previousPlayer));
const clip = computed({
  get: () => prefs.clips[prefs.clip],
  set: entry => { prefs.clips[prefs.clip] = entry; },
});
const stationDraft = ref(null);
const selectedStation = computed(() => {
  if (prefs.station === prefs.stations.length && stationDraft.value) return "add";
  return prefs.stations.length ? prefs.station : "";
});
const validStation = computed(() => !stationDraft.value
  || (stationDraft.value.name.trim().length > 0 && isStreamUrl(stationDraft.value.url)));

function editStation(value) {
  prefs.station = value === "add" ? prefs.stations.length : Number(value);
  stationDraft.value = value === "add" || prefs.stations.length
    ? { name: "", url: "", ...prefs.stations[prefs.station] } : null;
}

function keepStation() {
  if (!stationDraft.value || !validStation.value) return;
  const { name, url } = stationDraft.value;
  prefs.stations[prefs.station] = { name: name.trim(), url: url.trim() };
}

function chooseStation(value) {
  keepStation();
  editStation(value);
}

function removeStation(index, next) {
  prefs.stations.splice(index, 1);
  editStation(Math.max(0, next));
  if (next < 0) prefs.source = "off";
}

editStation(prefs.station);

function chooseClip(value) {
  if (value === "add") prefs.clips.push({ name: "", url: "" });
  prefs.clip = value === "add" ? prefs.clips.length - 1 : Number(value);
}

function removeClip(index, next) {
  prefs.clips.splice(index, 1);
  prefs.clip = Math.max(0, next);
  if (next < 0) prefs.source = "off";
}

const validClips = computed(() => prefs.clips.every(item =>
  youtubeVideo(item.url) && item.name.trim()));

function submit() {
  keepStation();
  const settings = { ...props.settings, ...v, player: cloneDeep(prefs) };

  if (prefs.station >= prefs.stations.length)
    settings.player.station = Math.min(previousPlayer.station,
      Math.max(0, prefs.stations.length - 1));

  if (!validClips.value) {
    settings.player.clips = previousPlayer.clips;
    settings.player.clip = previousPlayer.clip;
  }

  emit("done", settings);
}

const ready = computed(() => [v.focusMin, v.breakMin, v.meditationMin]
  .every(min => Number.isFinite(min) && min > 0)
  && (prefs.source !== "youtube" || (prefs.clips.length > 0 && validClips.value))
  && (prefs.source !== "radio" || (!!stationDraft.value && validStation.value)));
</script>

<template>
  <UiWindow
    title="✦ Pomodoro & Meditation"
    submit="Save"
    :ready="ready"
    @submit="submit"
  >
    <div class="ui-pomodoro-window__lengths">
      <UiField name="Focus">
        <UiFieldText v-model="v.focusMin" type="number" placeholder="minutes" />
      </UiField>
      <UiField name="Break">
        <UiFieldText v-model="v.breakMin" type="number" placeholder="minutes" />
      </UiField>
      <UiField name="Meditation">
        <UiFieldText v-model="v.meditationMin" type="number" placeholder="minutes" />
      </UiField>
    </div>
    <hr>
    <UiField class="ui-wrap" name="Музыка для фокуса и плеера">
      <UiFieldChoice
        v-model="prefs.source"
        grouped
        label="Источник музыки"
        :choices="sources"
      />
    </UiField>
    <MediaLinkFields
      v-if="prefs.source === 'radio'"
      v-model="stationDraft"
      :items="prefs.stations"
      :selected="selectedStation"
      :labels="stationLabels"
      :validate-url="isStreamUrl"
      @choose="chooseStation"
      @remove="removeStation"
    />
    <MediaLinkFields
      v-else-if="prefs.source === 'youtube'"
      v-model="clip"
      :items="prefs.clips"
      :selected="prefs.clips.length ? prefs.clip : ''"
      :labels="clipLabels"
      :validate-url="youtubeVideo"
      @choose="chooseClip"
      @remove="removeClip"
    />
    <UiField class="ui-wrap" name="Громкость">
      <input
        v-model.number="prefs.volume"
        type="range"
        min="0"
        max="100"
        aria-label="Громкость"
      >
      <output>{{ prefs.volume }}%</output>
    </UiField>
    <hr>
    <UiField class="ui-wrap" name="Музыка для медитации">
      <UiFieldChoice v-model="v.music" :choices="MUSICS" />
    </UiField>
    <template #footer>
      <button type="button" @click="frame.close()">Отмена</button>
    </template>
  </UiWindow>
</template>
