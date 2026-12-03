// Components reading a named field update when the store changes it.
import { computed, reactive } from "vue";

/** @import {Reactive} from "vue" */

/** @template {object} State */
export class Store {
  /** @param {{state: State, getters?: Record<string, (state: Reactive<State>) => unknown>}} opts */
  constructor({ state, getters = {} }) {
    this.state = reactive(state);
    for (const [name, read] of Object.entries(getters)) {
      state[name] = computed(() => read(this.state));
    }
  }
}
