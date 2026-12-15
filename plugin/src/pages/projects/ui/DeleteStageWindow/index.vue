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
