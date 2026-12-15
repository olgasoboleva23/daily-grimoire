<script setup>
import { useTaskStore } from "#/entities/task/index.js";
import { useProjectStore, Stage } from "#/entities/project/index.js";
import { computed, inject, provide } from "vue";
import ProjectList from "./ProjectList/index.vue";
import ProjectPage from "./ProjectPage/index.vue";

const taskStore = useTaskStore();
const projectStore = useProjectStore();

const props = defineProps({ state: { type: Object, required: true } });
const ui = inject("ui");
const view = { state: props.state,
  open: (key, e) => ui.go("projects", { open: key }, e) };
provide("projects", view);
const stageEntries = computed(() => Stage.index(taskStore.occurrences, taskStore.catalog));
const open = computed(() => projectStore.projects?.has(view.state.open));
</script>

<template>
  <div class="ui-view__page markdown-preview-view markdown-rendered dashboard">
    <ProjectPage v-if="open" :stage-entries="stageEntries" />
    <ProjectList v-else :stage-entries="stageEntries" />
  </div>
</template>
