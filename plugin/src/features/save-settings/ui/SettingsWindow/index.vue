<!-- Edits a copy of the five settings tabs and keeps invalid values open for correction. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import cloneDeep from "lodash/cloneDeep.js";
import { computed, reactive } from "vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import UiFieldList from "#/shared/ui/UiFieldList/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import { filled, groupsFilled, useWrite } from "#/shared/ui/Window/index.ts";
import { useSettingsStore, THEMES } from "#/shared/config/index.js";
import { saveSettings } from "../../scenario/saveSettings.js";

const settingsStore = useSettingsStore();

const props = defineProps({ values: { type: Object, required: true } });
const emit = defineEmits(["done"]);
const v = reactive(cloneDeep(props.values));
const tabs = computed(() => [
  { key: "appearance", text: t("app.settings.appearance") },
  { key: "difficulties", text: t("app.settings.difficulties") },
  { key: "areas", text: t("app.settings.areas") },
  { key: "xp", text: t("app.settings.xp") },
  { key: "recipes", text: t("food.recipes") },
]);
const difficulties = [
  { key: "label", name: t("common.fields.difficulty") },
  { key: "xp", name: t("app.settings.xpPoints"), wide: true },
  { key: "gold", name: t("common.fields.gold"), wide: true },
];
const areas = [
  { key: "key", name: t("common.fields.key"), wide: true },
  { key: "icon", name: t("common.fields.icon"), wide: true },
  { key: "title", name: t("common.fields.name"), wide: true },
  { key: "name", name: t("app.settings.radar"), wide: true },
  { key: "color", name: t("app.settings.colour"), narrow: true },
  { key: "apply", name: t("app.settings.apply"), narrow: true,
    title: t("app.settings.changedKey") },
];
const dishTypes = [
  { key: "key", name: t("common.fields.key"), wide: true },
  { key: "name", name: t("common.fields.name"), wide: true },
];
const [, spark, glow, aura, top] = settingsStore.levels.map(level => level.name);
const numbers = [
  { key: "spark", name: t("app.settings.upTo", { level: spark }), placeholder: "10" },
  { key: "glow", name: t("app.settings.upTo", { level: glow }), placeholder: "20" },
  { key: "aura", name: t("app.settings.top", { level: aura, top }), placeholder: "30" },
  { key: "base", name: t("app.settings.firstLevel"), placeholder: "100" },
  { key: "step", name: t("app.settings.nextLevel"), placeholder: "25" },
];
const ready = computed(() => groupsFilled(v.difficulties, ["xp", "gold"])
  && groupsFilled(v.areas, ["key", "icon", "title"])
  && numbers.every(({ key }) => filled(v[key])));
const { busy, run } = useWrite(emit);

const save = () => run(() => saveSettings(v));
</script>

<template>
  <UiWindow
    :title="t('app.settings.heading')"
    :submit="t('common.actions.save')"
    :tabs="tabs"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <template #tab:appearance>
      <UiField :name="t('app.settings.theme')">
        <UiFieldChoice v-model="v.theme" :choices="THEMES" />
      </UiField>
    </template>
    <template #tab:difficulties>
      <UiFieldList v-model="v.difficulties" :columns="difficulties" fixed>
        <template #label="{ group }">
          <span class="ui-field__label">{{ group.label }}</span>
        </template>
        <template #xp="{ group }">
          <UiFieldText
            v-model="group.xp"
            type="number"
            :placeholder="t('app.settings.xpPoints')"
            :readonly="group.key === 'none'"
          />
        </template>
        <template #gold="{ group }">
          <UiFieldText
            v-model="group.gold"
            type="number"
            :placeholder="t('app.settings.goldHint')"
          />
        </template>
      </UiFieldList>
    </template>
    <template #tab:areas>
      <UiFieldList v-model="v.areas" :columns="areas">
        <template #key="{ group }">
          <UiFieldText v-model="group.key" placeholder="body" />
        </template>
        <template #icon="{ group }">
          <UiFieldText v-model="group.icon" placeholder="🌺" />
        </template>
        <template #title="{ group }">
          <UiFieldText v-model="group.title" :placeholder="t('app.settings.exampleBody')" />
        </template>
        <template #name="{ group }">
          <UiFieldText v-model="group.name" :placeholder="t('app.settings.exampleVitality')" />
        </template>
        <template #color="{ group }">
          <UiFieldText v-model="group.color" type="color" placeholder="#e8609a" />
        </template>
        <template #apply="{ group }">
          <input v-model="group.apply" type="checkbox" :aria-label="t('app.settings.apply')">
        </template>
      </UiFieldList>
    </template>
    <template #tab:xp>
      <UiField v-for="field in numbers" :key="field.key" :name="field.name">
        <UiFieldText v-model="v[field.key]" type="number" :placeholder="field.placeholder" />
      </UiField>
    </template>
    <template #tab:recipes>
      <UiFieldList
        v-model="v.dishTypes"
        :name="t('app.settings.dishTypes')"
        :columns="dishTypes"
        start-empty
      >
        <template #key="{ group }">
          <UiFieldText v-model="group.key" placeholder="soup" />
        </template>
        <template #name="{ group }">
          <UiFieldText v-model="group.name" :placeholder="t('app.settings.exampleSoups')" />
        </template>
      </UiFieldList>
    </template>
  </UiWindow>
</template>
