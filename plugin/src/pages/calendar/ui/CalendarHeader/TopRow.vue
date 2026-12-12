<!-- the top row: the date field, ＋ task -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, inject } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { Platform } from "obsidian";
import { goTo, pickedDay } from "../../lib/tabState.js";
import { app } from "#/shared/host/index.js";
import { APP_NAME } from "#/shared/config/index.js";

const view = inject("calendar");
const base = computed(() => Platform.isMobile ? pickedDay(view.state, view.ctx) : view.ctx.base);

// emptied (the phone's "Reset"): today
const onDate = e => {
  const day = e.target.value || null;

  if (Platform.isMobile) view.state.picked = day;
  goTo(view.state, day, view.ctx);
};

const newTask = () => app.commands.executeCommandById("daily-grimoire:new-task");
</script>

<template>
  <div class="ui-cal__top ui-row ui-gap-s" data-part="header">
    <div class="ui-date"><input type="date" :value="base" @change="onDate"></div>
    <UiButton
      kind="chip"
      :title="tr('planning.calendar.newTaskTooltip', { app: APP_NAME })"
      @click="newTask"
    >{{ tr("planning.calendar.addTask") }}</UiButton>
  </div>
</template>
