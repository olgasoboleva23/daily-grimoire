<!-- Pool: by area, the longest since last done first (never done at the top); +📅 adds a copy
     to today -->
<script setup>
import { computed, inject } from "vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import GroupCard from "./GroupCard.vue";
import TaskCard from "../TaskCard/index.vue";

const EMPTY_POOL = "New task with «To pool» adds one here";
const view = inject("calendar");

const groups = computed(() => {
  const { model, areas } = view.ctx;

  return areas.group(model.pool, t => ({ task: view.info(t), meta: model.poolMeta(t) }));
});

</script>

<template>
  <UiEmpty v-if="!groups.length" :text="EMPTY_POOL" />
  <GroupCard
    v-for="g in groups"
    :key="g.key"
    :title="g.title"
    :fold-count="g.cards.length"
  >
    <TaskCard
      v-for="c in g.cards"
      :key="c.task.key"
      :task="c.task"
      :meta="c.meta"
    />
  </GroupCard>
</template>
