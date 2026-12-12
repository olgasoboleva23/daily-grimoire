<!-- The Medication Vue page: a tab per saved course
     (running first, then the newest start), the picked one below it (MedsCourse); no course yet:
     how to make one -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, ref } from "vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiTabs from "#/shared/ui/UiTabs/index.vue";
import { useCourseStore } from "#/entities/course/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { courseList } from "../lib/meds.js";
import { APP_NAME, pages } from "#/shared/config/index.js";
import MedsCourse from "./MedsCourse/index.vue";

const courseStore = useCourseStore();
const list = computed(() => courseList(courseStore.courses, todayYmd()));
const archived = computed(() => list.value.filter(c => c.archived));
const tabs = computed(() => {
  const active = list.value.filter(c => !c.archived)
    .map(c => ({ key: c.id, text: c.label, title: c.title }));

  if (archived.value.length) active.push({
    key: "archive", text: t("widgets.meds.archive"), title: t("widgets.meds.archivedCourses"),
  });
  return active;
});
const chosen = ref(null);
const archiveChoice = ref(null);
const tab = computed(() => tabs.value.some(t => t.key === chosen.value)
  ? chosen.value : tabs.value[0]?.key);
const picked = computed(() => tab.value === "archive"
  ? (archived.value.find(c => c.id === archiveChoice.value) ?? archived.value[0])?.id
  : tab.value);
</script>

<template>
  <div class="ui-view__page markdown-preview-view markdown-rendered dashboard">
    <h2>{{ pages.meds.title }}</h2>
    <UiEmpty
      v-if="!list.length"
      on-background
      :text="t('widgets.meds.noCoursesHint', { app: APP_NAME })"
    />
    <div v-else>
      <!-- one row, sideways scroll -->
      <UiTabs
        :model-value="tab"
        :tabs="tabs"
        on-background
        scroll
        @update:model-value="chosen = $event"
      />
      <UiTabs
        v-if="tab === 'archive'"
        :model-value="picked"
        :tabs="archived.map(c => ({ key: c.id, text: c.title }))"
        on-background
        scroll
        @update:model-value="archiveChoice = $event"
      />
      <MedsCourse
        :id="picked"
        :key="picked"
        :course="courseStore.courses.find(course => course.id === picked)"
        :today="todayYmd()"
      />
    </div>
  </div>
</template>
