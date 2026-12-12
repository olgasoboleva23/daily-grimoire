<!-- Промпты проекта (opened by the Projects list's Промпты): the shared Start and Final prompts,
     a tab each, the text and its variables (Start's: PROMPT_VARIABLES; Final has none). Сохранить
     greyed until both are written. Resolves true once savePrompts wrote -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import { filled, useWrite } from "#/shared/ui/Window/index.ts";
import { useSettingsStore } from "#/shared/config/index.js";
import { PROMPT_VARIABLES } from "../../lib/projects.js";
import { savePrompts } from "../../scenario/savePrompts.js";

const settingsStore = useSettingsStore();
const start = tr("planning.projects.start"), final = tr("planning.projects.final");
const startTab = `tab:${start}`, finalTab = `tab:${final}`;

const emit = defineEmits(["done"]);

const v = reactive({
  promptStart: settingsStore.promptStart, promptFinal: settingsStore.promptFinal,
});
const ready = computed(() => filled(v.promptStart) && filled(v.promptFinal));
const { busy, run } = useWrite(emit);

const save = () => run(async () => {
  await savePrompts(v);
  return true;
});
</script>

<template>
  <UiWindow
    :title="tr('planning.projects.projectPrompts')"
    :submit="tr('common.actions.save')"
    :tabs="[start, final]"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <template #[startTab]>
      <UiField :name="tr('planning.projects.start')">
        <UiFieldText v-model="v.promptStart" type="lines" />
      </UiField>
      <UiField :name="tr('planning.projects.variables')" :text="PROMPT_VARIABLES" />
    </template>
    <template #[finalTab]>
      <UiField :name="tr('planning.projects.final')">
        <UiFieldText v-model="v.promptFinal" type="lines" />
      </UiField>
      <UiField
        :name="tr('planning.projects.variables')"
        :text="tr('planning.projects.noVariables')"
      />
    </template>
  </UiWindow>
</template>
