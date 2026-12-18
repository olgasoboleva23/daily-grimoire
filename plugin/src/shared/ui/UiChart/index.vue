<!-- a chart by the Charts plugin (window.renderChart), block ui-chart: drawn again when its
     config or theme changes, destroyed with it; never wider than its place (index.scss) -->
<script setup>
import { useSettingsStore } from "#/shared/config/index.js";
import { useDashboardLoad } from "#/shared/lib/useDashboardLoad.js";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps({ config: { type: Object, default: null } });   // null: no chart
const box = ref(null), hasWidth = ref(false);
const loading = useDashboardLoad();
const settingsStore = useSettingsStore();
let chart = null, runs = 0, observer;

async function draw() {
  const n = ++runs;
  chart?.destroy();
  chart = null;
  box.value?.replaceChildren();
  if (!props.config || !box.value) return loading.finish();
  if (!box.value.clientWidth) {
    if (hasWidth.value) {
      // The box disappeared between size reports. Observe afresh so returning at the
      // previously reported size will notify us even if the hidden size was never delivered.
      hasWidth.value = false;
      observer.disconnect();
      observer.observe(box.value);
    }

    return loading.finish();
  }

  loading.start(n > 1);
  try {
    const made = await window.renderChart(props.config, box.value);

    if (n !== runs) return made?.destroy();   // superseded or unmounted
    chart = made;
  } finally {
    if (n === runs) loading.finish();
  }
}

// Charts can keep a 0×0 canvas if it starts inside a detached Obsidian tab.
onMounted(() => {
  const el = box.value;
  const measure = () => { hasWidth.value = el.clientWidth > 0; };

  observer = new el.ownerDocument.defaultView.ResizeObserver(measure);
  observer.observe(el);
  measure();
});
watch([() => props.config, () => settingsStore.theme, hasWidth], draw, { flush: "post" });
onBeforeUnmount(() => {
  observer?.disconnect();
  runs = -1;
  chart?.destroy();
});
</script>

<template>
  <div ref="box" class="ui-chart" />
</template>
