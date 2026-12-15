<!-- Quests: the tab's day, what is left of its plan (open tasks due that day), then what was done
     that day; a box ticks a task through the Tasks plugin, a done one's box takes it back -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { PendingTask } from "#/entities/task/index.js";
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadQuests } from "../lib/quests.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { useTaskStore } from "#/entities/task/index.js";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import { deferTick } from "#/features/complete-task/index.js";

const settingsStore = useSettingsStore();
const taskStore = useTaskStore();
</script>

<template>
  <UiWidget
    v-slot="{ data }"
    :card="{ title: t('widgets.quests.title'), meta: ['scroll'] }"
    :load="loadQuests"
    :dataview="[]"
    :stores="[() => settingsStore.areas, () => taskStore.occurrences]"
  >
    <div class="ui-quests">
      <UiEmpty
        v-if="!data.open.length && !data.done.length"
        :text="t('widgets.quests.empty')"
      />
      <div
        v-for="r in [...data.open, ...data.done]"
        :key="r.key"
        class="ui-quests__row ui-row ui-gap-s"
        :class="r.done && 'ui-quests__row--done'"
      >
        <PendingTask :task-key="r.t.sourceKey">
          <UiCheckbox
            :mark="r.done ? '✅' : '☐'"
            size="s"
            @tick="deferTick(r.t)"
          />
          <span class="ui-quests__label">{{ r.label }}</span>
        </PendingTask>
      </div>
    </div>
  </UiWidget>
</template>
