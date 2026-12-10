<script setup>
import { computed, inject, reactive, ref } from "vue";
import { isStreamUrl, playerDefaults, sources, stations, youtubeVideo } from "../../lib/player.js";
import { WINDOW } from "#/shared/ui/Window/index.ts";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import { MUSIC } from "../../lib/music.js";

const props = defineProps({ settings: { type: Object, required: true } });
const emit = defineEmits(["done"]);

const frame = inject(WINDOW);

const MUSICS = [
  { label: "—", value: null },
  ...Object.entries(MUSIC).map(([value, label]) => ({ label, value })),
];
const { focusMin, breakMin, meditationMin, music } = props.settings;
const v = reactive({ focusMin, breakMin, meditationMin, music: music ?? null });
const prefs = reactive(JSON.parse(JSON.stringify({ ...playerDefaults, ...props.settings.player })));
const clip = computed(() => prefs.clips[prefs.clip]);
const stationDraft = ref(null);
const stationCount = computed(() => stations.length + prefs.customStations.length);
const validStation = computed(() => !stationDraft.value
  || (stationDraft.value.name.trim().length > 0 && isStreamUrl(stationDraft.value.url)));

function editStation(value) {
  prefs.station = value === "add" ? stationCount.value : Number(value);
  const index = prefs.station - stations.length;
  stationDraft.value = index < 0 ? null : { name: "", url: "", ...prefs.customStations[index] };
}

function keepStation() {
  if (!stationDraft.value || !validStation.value) return;
  const { name, url } = stationDraft.value;
  prefs.customStations[prefs.station - stations.length] = { name: name.trim(), url: url.trim() };
}

function chooseStation(value) {
  keepStation();
  editStation(value);
}

editStation(prefs.station);

function chooseClip(value) {
  if (value === "add") prefs.clips.push({ name: "", url: "" });
  prefs.clip = value === "add" ? prefs.clips.length - 1 : Number(value);
}

const validClips = computed(() => prefs.clips.every(item =>
  youtubeVideo(item.url) && item.name.trim()));

function submit() {
  keepStation();
  const settings = { ...props.settings, ...v, player: JSON.parse(JSON.stringify(prefs)) };

  if (prefs.station >= stationCount.value) {
    settings.player.station = props.settings.player?.station ?? playerDefaults.station;
  }

  if (!validClips.value) {
    const previous = props.settings.player ?? playerDefaults;
    settings.player.clips = previous.clips;
    settings.player.clip = previous.clip;
  }

  emit("done", settings);
}

const ready = computed(() => [v.focusMin, v.breakMin, v.meditationMin]
  .every(min => Number.isFinite(min) && min > 0)
  && (prefs.source !== "youtube" || validClips.value)
  && (prefs.source !== "radio" || validStation.value));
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
    <UiField v-if="prefs.source === 'radio'" class="ui-wrap" name="Станция">
      <select
        :value="prefs.station === stationCount ? 'add' : prefs.station"
        class="dropdown"
        style="--dropdown-fitted-width: 100%"
        aria-label="Станция"
        @change="chooseStation($event.target.value)"
      >
        <option v-for="(station, i) in [...stations, ...prefs.customStations]" :key="i" :value="i">
          {{ station.name }}
        </option>
        <option value="add">＋ Добавить станцию</option>
      </select>
    </UiField>
    <template v-if="prefs.source === 'radio' && stationDraft">
      <UiField class="ui-wrap" name="Название">
        <UiFieldText v-model="stationDraft.name" aria-label="Название станции" />
      </UiField>
      <UiField class="ui-wrap" name="Прямая ссылка на аудиопоток">
        <UiFieldText
          v-model="stationDraft.url"
          type="url"
          aria-label="Прямая ссылка на аудиопоток"
          placeholder="https://radio.example/stream"
        />
        <span v-if="stationDraft.url && !isStreamUrl(stationDraft.url)">
          Нужна ссылка HTTP или HTTPS
        </span>
      </UiField>
    </template>
    <template v-if="prefs.source === 'youtube'">
      <UiField class="ui-wrap" name="Сохранённые ссылки">
        <select
          :value="prefs.clip"
          class="dropdown"
          style="--dropdown-fitted-width: 100%"
          aria-label="Сохранённые ссылки"
          @change="chooseClip($event.target.value)"
        >
          <option v-for="(item, i) in prefs.clips" :key="i" :value="i">
            {{ item.name || "Новая ссылка" }}
          </option>
          <option value="add">＋ Добавить ссылку</option>
        </select>
      </UiField>
      <UiField class="ui-wrap" name="Название">
        <UiFieldText v-model="clip.name" aria-label="Название записи" />
      </UiField>
      <UiField class="ui-wrap" name="Ссылка YouTube">
        <UiFieldText
          v-model="clip.url"
          type="url"
          aria-label="Ссылка YouTube"
          placeholder="https://youtu.be/…"
        />
        <span v-if="clip.url && !youtubeVideo(clip.url)">Нужна ссылка на видео YouTube</span>
      </UiField>
    </template>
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
