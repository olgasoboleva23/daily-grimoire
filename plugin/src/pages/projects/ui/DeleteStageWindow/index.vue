<!-- Delete stage? (opened by a stage's 🗑️, ProjectPage/ProjectStage.vue): the stage's name and
     a checkbox to delete its tasks too (only open undated copies no other stage holds). Resolves
     true once deleteStage wrote, against `stage`: the stage as it was on disk when it opened -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { ref } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import { useWrite } from "#/shared/ui/Window/index.ts";
import { deleteStage } from "../../scenario/deleteStage.js";

const props = defineProps({
  project: { type: Number, required: true },
  stage: { type: Object, required: true },
});
const emit = defineEmits(["done"]);

const deleteTasks = ref(false);
const { busy, run } = useWrite(emit);

const remove = () => run(() =>
  deleteStage(props.project, props.stage, { deleteTasks: deleteTasks.value }));
</script>

<template>
  <UiWindow
    :title="tr('planning.projects.confirmDeleteStage')"
    :submit="tr('common.actions.delete')"
    :busy="busy"
    @submit="remove"
  >
    <UiField :name="tr('planning.projects.stage')" :text="stage.name" />
    <UiField
      :name="tr('planning.projects.deleteStageTasks')"
      :description="tr('planning.projects.deleteStageTasksHint')"
      toggle
    >
      <input
        v-model="deleteTasks"
        type="checkbox"
        :aria-label="tr('planning.projects.deleteStageTasks')"
      >
    </UiField>
  </UiWindow>
</template>
