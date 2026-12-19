<script setup>
import { computed, inject, nextTick, provide, ref, watch } from "vue";
import { Platform } from "obsidian";
import { t } from "#/shared/i18n/index.js";
import { useSettingsStore, pages } from "#/shared/config/index.js";
import PageNavigation from "./PageNavigation/index.vue";
import Widget from "#/shared/ui/UiWidget.vue";
import { pageMap } from "../pageMap.js";

const settingsStore = useSettingsStore();

const ui = inject("ui"), phone = Platform.isMobile;
const syncing = ui.syncing;
const tabRoot = ref(null);
provide("tabRoot", tabRoot);
const page = computed(() => pages[ui.state.page]);
watch(() => ui.state.page, async () => {
  await nextTick();
  ui.app.workspace.trigger("ui:page");
});
</script>

<template>
  <div
    ref="tabRoot"
    :class="['ui-view dashboard', { 'ui-view--phone': phone }]"
    :data-page="ui.state.page"
    :data-theme="settingsStore.theme"
  >
    <div v-if="!phone && syncing" class="ui-syncing" role="status">
      <span class="ui-syncing__star" aria-hidden="true">✦</span>{{ t("app.status.syncing") }}
    </div>
    <div class="ui-view__pages">
      <KeepAlive :include="['CalendarPage', 'DashboardPage']">
        <component
          :is="pageMap[ui.state.page]"
          v-if="!page.widget"
          :key="ui.state.page"
          :state="ui.state[ui.state.page]"
        />
      </KeepAlive>
      <div
        v-if="page.widget"
        :key="ui.state.page"
        class="ui-view__page markdown-preview-view markdown-rendered dashboard"
      >
        <h2>{{ page.title }}</h2>
        <Widget
          v-slot="state"
          :load="pageMap[ui.state.page].load"
          :watches="pageMap[ui.state.page].watches"
          :stores="pageMap[ui.state.page].stores"
          :watches-note="pageMap[ui.state.page].watchesNote"
          :note="page.note"
          :card="page.card ? { meta: ['hero'] } : undefined"
          :class="pageMap[ui.state.page].bodyClass"
        >
          <component :is="pageMap[ui.state.page].view" :state="state" />
        </Widget>
      </div>
    </div>
    <!-- Each desktop tab displays the hosts of its own dialogs. -->
    <component :is="'slot'" />
    <div class="ui-view__nav ui-menu"><PageNavigation /></div>
  </div>
</template>
