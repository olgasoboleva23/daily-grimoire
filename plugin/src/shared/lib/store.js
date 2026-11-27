// Components reading a named field update when the store changes it.
import { computed, reactive } from "vue";

export class Store {
  constructor({ state, getters = {} }) {
    this.state = reactive(state);
    for (const [name, read] of Object.entries(getters)) {
      state[name] = computed(() => read(this.state));
    }
  }
}
