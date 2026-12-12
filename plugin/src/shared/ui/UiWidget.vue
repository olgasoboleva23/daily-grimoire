<script>
// Preserve a page widget's height while its replacement loads.
const heights = new WeakMap();
</script>

<script setup>
import {
  inject, nextTick, onMounted, onActivated, onErrorCaptured, provide, reactive, ref, watch,
} from "vue";
import { useDashboardLoad } from "#/shared/lib/useDashboardLoad.js";
import { useObsidian } from "#/shared/lib/vueApp.ts";
import {
  useDataviewChanges, useFileChanges, useRedraw, useWhenIndexed,
} from "#/shared/lib/use.js";
import { app, blockDv } from "#/shared/host/index.js";
import UiCard from "#/shared/ui/UiCard/index.vue";
import UiFailed from "#/shared/ui/UiFailed.vue";

const props = defineProps({
  load: { type: Function, required: true },
  note: { type: String, default: "" },
  stores: { type: Array, default: null },
  watches: { type: Array, default: null },
  watchesNote: { type: Function, default: null },
  dataview: { type: Array, default: null },
  follows: { type: Boolean, default: true },
  card: { type: Object, default: null },
});
const root = ref(null), owner = useObsidian(), state = reactive({ data: null, error: null });
const loading = useDashboardLoad();
const dashboardDate = inject("dashboardDate", null);
const sourcePath = props.note;
const kept = heights.get(props.load)?.get(sourcePath);
const el = () => root.value?.$el ?? root.value;
const retry = () => void refresh();
let runs = 0, gone = false;
owner.register(() => { gone = true; });
provide("sourcePath", sourcePath);
provide("retry", retry);
onErrorCaptured(error => { state.error = error.message; console.error(error); return false; });

async function refresh() {
  const n = ++runs;

  if (props.follows) loading.start(state.data !== null || state.error !== null);

  try {
    const day = dashboardDate?.value;
    const data = await props.load({
      day, get dv() { return blockDv(sourcePath, day); }, app, sourcePath,
    });

    if (gone || n !== runs) return;
    Object.assign(state, { data, error: null });
    await nextTick();
    if (gone || n !== runs) return;
    const body = root.value.body ?? el();

    if (!heights.has(props.load)) heights.set(props.load, new Map());
    heights.get(props.load).set(sourcePath, body.offsetHeight);
  } catch (error) {
    if (gone || n !== runs) return;
    console.error(error);
    state.error = error.message;
    await nextTick();
  } finally {
    if (n === runs) loading.finish();
  }
}

let catchUp = () => {};

onActivated(() => catchUp());
onMounted(() => {
  if (props.follows === false) return retry();
  const redraws = useRedraw(owner, () => el().isConnected && el().isShown(), retry);
  const { redraw } = redraws;

  catchUp = redraws.catchUp;
  owner.registerEvent(app.workspace.on("ui:theme", redraw));
  const dataview = props.dataview;
  const native = props.watches?.filter(path => !dataview?.includes(path));

  if (props.stores?.length) owner.register(watch(props.stores, redraw));
  if (native?.length || props.watchesNote) useFileChanges(owner, redraw, path =>
    native?.some(w => w.endsWith("/") ? path.startsWith(w) : path === w)
      || props.watchesNote?.(state.data, path), true);
  if (dataview?.length)
    useDataviewChanges(owner, redraw, { watched: path => dataview.includes(path) });

  if (dashboardDate) owner.register(watch(dashboardDate, retry));
  if (dataview) useWhenIndexed(owner, retry); else retry();
});
defineExpose({ state, refresh });
</script>

<template>
  <component
    :is="props.card ? UiCard : 'div'"
    ref="root"
    v-bind="card"
  >
    <template v-if="$slots.title" #title><slot name="title" :ready="!!state.data" /></template>
    <template v-if="$slots.button" #button><slot name="button" /></template>
    <UiFailed v-if="state.error" :text="state.error" @retry="retry" />
    <div
      v-else-if="state.data === null"
      class="ui-card__skeleton"
      :style="kept ? { minHeight: `${kept}px` } : null"
    />
    <slot v-else :data="state.data" />
  </component>
</template>
