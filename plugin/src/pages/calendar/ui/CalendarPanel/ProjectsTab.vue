<!-- Projects: a card per project with open tasks (a Done one too), a stage's name over them -->
<script setup>
import { computed, inject } from "vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import GroupCard from "./GroupCard.vue";
import TaskCard from "../TaskCard/index.vue";

const EMPTY_PROJECTS = "Projects are kept in projects.json";
const props = defineProps({ projects: { type: Array, required: true } });
const view = inject("calendar");

const cards = computed(() => props.projects.map(p => ({
  ...p,
  stages: p.stages.map(s => ({
    name: s.name,
    cards: s.entries.map(e => ({
      task: view.info(e.t), meta: e.t.date ? `📅 ${e.t.date}` : "",
    })),
  })),
})));
</script>

<template>
  <UiEmpty v-if="!cards.length" :text="EMPTY_PROJECTS" />
  <GroupCard v-for="p in cards" :key="p.key" :title="p.title">
    <template v-for="(s, i) in p.stages" :key="`${i} ${s.name}`">
      <div class="ui-cal__stage">{{ s.name }}</div>
      <TaskCard
        v-for="c in s.cards"
        :key="c.task.key"
        :task="c.task"
        :meta="c.meta"
      />
    </template>
  </GroupCard>
</template>
