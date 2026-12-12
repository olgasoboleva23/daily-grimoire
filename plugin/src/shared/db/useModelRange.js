// Views showing the same dates share one query and release it when the last view closes.
import { computed, shallowReactive, shallowRef, watch } from "vue";

const ranges = new WeakMap();

export function useModelRange(model, range, readRange) {
  const selected = shallowRef();
  watch(range, (dates, _, onCleanup) => {
    if (!ranges.has(readRange)) ranges.set(readRange, new Map());
    const open = ranges.get(readRange);
    const key = JSON.stringify(dates);
    let entry = open.get(key);

    if (!entry) {
      const state = shallowReactive({ data: null, error: "" });
      const load = orm => {
        try {
          state.data = readRange(orm, dates);
          state.error = "";
        } catch (error) {
          state.error = error.message;
        }
      };

      const stop = model.subscribe(load, () => { state.data = null; });
      entry = { state, stop, load, readers: 0 };
      open.set(key, entry);
    }

    selected.value = entry;
    entry.readers++;
    onCleanup(() => {
      if (--entry.readers) return;
      entry.stop();
      open.delete(key);
    });
  }, { immediate: true });

  return {
    data: computed(() => selected.value.state.data),
    error: computed(() => selected.value.state.error),
    retry: () => model.read(selected.value.load),
  };
}
