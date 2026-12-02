<script setup>
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import GroupCard from "./GroupCard.vue";
import PanelTask from "./PanelTask.vue";

defineProps({ projects: { type: Array, required: true } });
</script>

<template>
  <UiEmpty v-if="!projects.length" text="Нет проектных задач с такими фильтрами" />
  <GroupCard v-for="p in projects" :key="p.key" :title="p.title">
    <template v-for="(s, i) in p.stages" :key="`${i} ${s.name}`">
      <div class="ui-cal__stage">{{ s.name }}</div>
      <PanelTask
        v-for="{ t } in s.entries"
        :key="t.sourceKey"
        :task="t"
        :meta="t.date && !t.isArchived ? `📅 ${t.date}` : ''"
      />
    </template>
  </GroupCard>
</template>
