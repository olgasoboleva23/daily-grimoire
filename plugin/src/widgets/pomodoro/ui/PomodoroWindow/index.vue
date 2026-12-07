<script setup>
import { computed, inject, reactive } from "vue";
import { Platform } from "obsidian";
import { playerDefaults, sources, stations, youtubeVideo } from "../../lib/player.js";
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

function chooseClip(value) {
  if (value === "add") prefs.clips.push({ name: "", url: "" });
  prefs.clip = value === "add" ? prefs.clips.length - 1 : Number(value);
}

const validClips = computed(() => prefs.clips.every(item =>
  youtubeVideo(item.url) && item.name.trim()));

function submit() {
  const settings = { ...props.settings, ...v };

  if (!Platform.isMobile) {
    settings.player = JSON.parse(JSON.stringify(prefs));
    if (!validClips.value) {
      const previous = props.settings.player ?? playerDefaults;
      settings.player.clips = previous.clips;
      settings.player.clip = previous.clip;
    }
  }

  emit("done", settings);
}

const ready = computed(() => [v.focusMin, v.breakMin, v.meditationMin]
  .every(min => Number.isFinite(min) && min > 0)
  && (Platform.isMobile || prefs.source !== "youtube" || validClips.value));
</script>

<template>
  <UiWindow
    title="✦ Pomodoro & Meditation"
    submit="Save"
    :ready="ready"
    @submit="submit"
  >
    <div :class="{ 'ui-pomodoro-window__lengths': !Platform.isMobile }">
      <UiField name="Focus">
        <UiFieldText v-model="v.focusMin" type="number" placeholder="minutes" />
      </UiField>
      <UiField name="Break">
        <UiFieldText v-model="v.breakMin" type="number" placeholder="minutes" />
      </UiField>
      <hr v-if="Platform.isMobile">
      <UiField name="Meditation">
        <UiFieldText v-model="v.meditationMin" type="number" placeholder="minutes" />
      </UiField>
    </div>
    <template v-if="!Platform.isMobile">
      <hr>
      <UiField name="Музыка для фокуса и плеера">
        <UiFieldChoice
          v-model="prefs.source"
          grouped
          label="Источник музыки"
          :choices="sources"
        />
      </UiField>
      <UiField v-if="prefs.source === 'radio'" name="Станция">
        <select v-model="prefs.station" aria-label="Станция">
          <option v-for="(station, i) in stations" :key="station.url" :value="i">
            {{ station.name }}
          </option>
        </select>
      </UiField>
      <template v-if="prefs.source === 'youtube'">
        <UiField name="Сохранённые ссылки">
          <select
            :value="prefs.clip"
            aria-label="Сохранённые ссылки"
            @change="chooseClip($event.target.value)"
          >
            <option v-for="(item, i) in prefs.clips" :key="i" :value="i">
              {{ item.name || "Новая ссылка" }}
            </option>
            <option value="add">＋ Добавить ссылку</option>
          </select>
        </UiField>
        <UiField name="Название">
          <UiFieldText v-model="clip.name" aria-label="Название записи" />
        </UiField>
        <UiField name="Ссылка YouTube">
          <UiFieldText
            v-model="clip.url"
            type="url"
            aria-label="Ссылка YouTube"
            placeholder="https://youtu.be/…"
          />
          <span v-if="clip.url && !youtubeVideo(clip.url)">Нужна ссылка на видео YouTube</span>
        </UiField>
      </template>
      <UiField name="Громкость">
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
    </template>
    <UiField :name="Platform.isMobile ? 'Music' : 'Музыка для медитации'">
      <UiFieldChoice v-model="v.music" :choices="MUSICS" />
    </UiField>
    <template v-if="!Platform.isMobile" #footer>
      <button type="button" @click="frame.close()">Отмена</button>
    </template>
  </UiWindow>
</template>
