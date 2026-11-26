<!-- Level and XP: the level, total XP, progress to the next level; HP and MP bars, their reasons in
     the tooltip (v-tip) -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { loadLevelToday } from "../../model/store/xp.js";
import { taskStore } from "#/entities/task/index.js";
import { cycleStore } from "#/entities/cycle/index.js";
import { vTip } from "#/shared/ui/tooltip.js";
</script>

<template>
  <UiWidget
    v-slot="{ data }"
    :card="{ title: 'Level' }"
    :load="loadLevelToday"
    :stores="[taskStore.version, cycleStore.log]"
  >
    <div class="ui-level ui-row ui-gap-3xl">
      <div class="ui-level__icon ui-center" />
      <div class="ui-level__body ui-grow ui-col ui-gap-xs">
        <div class="ui-level__text">Level: {{ data.level }} |
          Total XP: {{ data.total }}</div>
        <div class="ui-level__text">Progress: {{ data.progress }}/{{ data.cost }}</div>
        <div class="ui-level__progress">
          <div class="ui-level__progress-fill" :style="`width:${data.fill}%`" />
        </div>
        <div class="ui-level__vitals">
          <div
            v-for="v in data.vitals"
            :key="v.name"
            v-tip="v.title"
            class="ui-level__vital ui-row ui-gap-s"
            :class="`ui-level__vital--${v.mod}`"
          >
            <b class="ui-level__vital-name">{{ v.name }}</b>
            <div class="ui-level__vital-bar ui-grow">
              <i class="ui-level__vital-fill" :style="`width: ${v.width}%`" />
            </div>
            <span class="ui-level__vital-value">{{ v.value }}/{{ v.max }}</span>
          </div>
        </div>
      </div>
    </div>
  </UiWidget>
</template>
