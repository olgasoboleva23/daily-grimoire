<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import GroupCard from "./GroupCard.vue";
import PanelTask from "./PanelTask.vue";

defineProps({ projects: { type: Array, required: true } });
</script>

<template>
  <UiEmpty v-if="!projects.length" :text="tr('planning.calendar.noProjectTasks')" />
  <GroupCard v-for="p in projects" :key="p.key" :title="p.title">
    <template v-for="(s, i) in p.stages" :key="`${i} ${s.name}`">
      <div class="ui-cal__stage">{{ s.name }}</div>
      <PanelTask
        v-for="{ t } in s.entries"
        :key="t.sourceKey"
        :task="t"
        :meta="t.plan?.date && !t.isArchived ? `📅 ${t.plan?.date}` : ''"
      />
    </template>
  </GroupCard>
</template>
