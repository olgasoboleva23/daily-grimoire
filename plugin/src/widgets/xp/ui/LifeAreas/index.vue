<!-- Life Areas: the radar of XP per area, the caption under it -->
<script setup>
import { computed, onErrorCaptured, onMounted, ref, shallowRef, watch } from "vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import { taskStore } from "#/entities/task/index.js";
import { LifeAreaReport } from "../../model/lifeAreaReport.js";
import { settingsStore } from "#/shared/config/index.js";
import UiFailed from "#/shared/ui/UiFailed.vue";
import UiChart from "#/shared/ui/UiChart/index.vue";

const props = defineProps({ day: { type: String, required: true } });
const emit = defineEmits(["drawn"]);
const data = computed(() => new LifeAreaReport(taskStore.tasks, props.day));
const chart = shallowRef(null), error = ref(null);
onErrorCaptured(e => { error.value = e.message; console.error(e); return false; });
// The tab's palette is available once its shadow DOM has mounted.
onMounted(() => {
  watch([data, () => settingsStore.theme], ([areas]) => {
    chart.value = areas.chart;
    error.value = null;
  }, { immediate: true });
});
watch(data, () => emit("drawn"), { flush: "post" });
</script>

<template>
  <UiCard title="Life Areas">
    <UiFailed v-if="error" :text="error" @retry="error = null" />
    <template v-else>
      <UiChart :config="chart" />
      <div class="ui-areas__caption ui-text-center">last 4 weeks</div>
    </template>
  </UiCard>
</template>
