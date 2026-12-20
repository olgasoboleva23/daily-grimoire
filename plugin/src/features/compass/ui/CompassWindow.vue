<script setup>
import { computed, reactive, ref } from "vue";
import { Notice } from "obsidian";
import { t } from "#/shared/i18n/index.js";
import { useSettingsStore } from "#/shared/config/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import CompassDial from "./CompassDial.vue";

const props = defineProps({
  project: { type: Object, default: null },
  entries: { type: Array, default: () => [] },
  stages: { type: String, default: "" },
  tab: { type: String, default: "free" },
});
defineEmits(["done"]);
const settings = useSettingsStore();
const tabs = [
  { value: "start", label: t("planning.projects.start") },
  { value: "final", label: t("planning.projects.final") },
  { value: "free", label: t("app.compass.free") },
];
const fields = {
  name: t("common.fields.name"), result: t("planning.projects.result"),
  notes: t("common.fields.notes"), journal: t("app.compass.journal"),
  stages: t("app.compass.stages"),
};
const include = reactive({ name: true, result: true, notes: false, journal: true, stages: false });
const tab = ref(props.tab);
const drafts = reactive({ start: "", final: settings.promptFinal, free: "", preview: "" });
const preview = ref(false);
const field = computed(() => tab.value === "start" && preview.value ? "preview" : tab.value);
const text = computed(() => drafts[field.value].trim());
const vFocus = { mounted: el => el.focus() };

function review() {
  const { name, result, notes } = props.project;
  const context = {
    name: include.name ? name : null,
    result: include.result ? result : null,
    notes: include.notes ? notes : null,
  };
  const entries = include.journal ? props.entries : [];

  drafts.preview = settings.startPrompt.fill(context, entries, text.value);
  if (include.stages && props.stages) drafts.preview += "\n\n" + props.stages;
  preview.value = true;
}

async function copy() {
  try {
    await navigator.clipboard.writeText(text.value);
    new Notice(t("planning.projects.promptCopied"));
  } catch {
    new Notice(t("planning.projects.promptCopyFailed"));
  }
}
</script>

<template>
  <UiWindow
    :title="t('app.compass.title')"
    :frame-class="project ? 'ui-compass ui-compass--project' : 'ui-compass'"
  >
    <div class="ui-compass__body">
      <div class="ui-compass__object">
        <CompassDial />
        <div v-if="project" class="ui-compass__caption ui-text-center">{{ project.name }}</div>
      </div>
      <div class="ui-col ui-gap-xl ui-compass__form">
        <UiFieldChoice
          v-if="project"
          v-model="tab"
          grouped
          :label="t('app.compass.title')"
          :choices="tabs"
        />
        <label class="ui-col ui-gap-m">
          <strong>{{ t('app.compass.' + field) }}</strong>
          <UiFieldText
            :key="field"
            v-model="drafts[field]"
            v-focus
            type="lines"
            :class="{ 'ui-compass__full': field === 'preview' || tab === 'final' }"
            :placeholder="t('app.compass.placeholder')"
          />
        </label>
        <div v-if="field === 'start'">
          <strong>{{ t("app.compass.include") }}</strong>
          <div class="ui-compass__options">
            <label v-for="(label, key) in fields" :key="key" class="ui-row ui-gap-m">
              <input v-model="include[key]" type="checkbox">
              {{ label }}
            </label>
          </div>
        </div>
        <small>{{ t(field === 'final' ? 'app.compass.sameChat' : field === 'start'
          ? 'app.compass.before' : 'app.compass.history') }}</small>
        <div class="ui-row ui-gap-m ui-compass__actions">
          <UiButton
            v-if="field === 'preview'"
            kind="text"
            @click="preview = false"
          >{{ t("app.compass.back") }}</UiButton>
          <UiButton
            v-if="field === 'free' || field === 'preview'"
            :disabled="!text"
            kind="text"
            :title="t('common.actions.copy')"
            @click="copy"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              aria-hidden="true"
            >
              <rect
                x="8"
                y="8"
                width="13"
                height="13"
                rx="2.5"
              />
              <path d="M15 5q0-2-2-2H5q-2 0-2 2v8q0 2 2 2" />
            </svg>
          </UiButton>
          <UiButton
            v-if="field === 'final'"
            kind="text"
            block
            class="ui-compass__primary mod-cta"
            :disabled="!text"
            @click="copy"
          >{{ t("app.compass.copyFinal") }}</UiButton>
          <UiButton
            v-else-if="field === 'start'"
            kind="text"
            block
            class="ui-compass__primary mod-cta"
            @click="review"
          >{{ t("app.compass.review") }} →</UiButton>
          <UiButton
            v-else
            kind="text"
            block
            class="ui-compass__primary mod-cta"
            :href="text ? 'https://www.google.com/search?udm=50&q=' + encodeURIComponent(text) : null"
            :aria-disabled="!text"
            target="_blank"
            rel="noopener noreferrer"
          >{{ t("app.compass.ask") }} ↗</UiButton>
        </div>
      </div>
    </div>
  </UiWindow>
</template>
