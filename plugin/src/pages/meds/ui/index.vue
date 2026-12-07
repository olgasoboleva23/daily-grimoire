<!-- The Medication Vue page: a tab per course of courses.json
     (running first, then the newest start), the picked one below it (MedsCourse); no course yet:
     how to make one -->
<script>
import { todayYmd } from "#/shared/lib/dates.js";
import { readCourses } from "#/entities/course/index.js";
import { courseList } from "../lib/meds.js";

export async function loadMeds() {
  const courses = await readCourses(), today = todayYmd();

  return { list: courseList(courses, today), courses, today };
}
</script>

<script setup>
import { computed, ref } from "vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiTabs from "#/shared/ui/UiTabs/index.vue";
import { APP_NAME } from "#/shared/config/index.js";
import MedsCourse from "./MedsCourse/index.vue";

const props = defineProps({ state: { type: Object, required: true } });
const list = computed(() => props.state.data.list);
const archived = computed(() => list.value.filter(c => c.archived));
const tabs = computed(() => {
  const active = list.value.filter(c => !c.archived)
    .map(c => ({ key: c.id, text: c.label, title: c.title }));

  if (archived.value.length) active.push({ key: "archive", text: "Архив", title: "Архив курсов" });
  return active;
});
const chosen = ref(null);
const archiveChoice = ref(null);
const tab = computed(() => tabs.value.some(t => t.key === chosen.value) ? chosen.value : tabs.value[0]?.key);
const picked = computed(() => tab.value === "archive"
  ? (archived.value.find(c => c.id === archiveChoice.value) ?? archived.value[0])?.id
  : tab.value);
</script>

<template>
  <UiEmpty
    v-if="!list.length"
    on-background
    :text="`No courses yet: ${APP_NAME}: New medication course`"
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
      :course="state.data.courses[picked]"
      :today="state.data.today"
    />
  </div>
</template>
