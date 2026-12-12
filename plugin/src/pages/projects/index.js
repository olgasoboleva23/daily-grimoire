// The projects tab, its persisted layout state, and the journal store filled by vault sync.
export { default } from "./ui/index.vue";

export { readState } from "./lib/tabState.js";

export { useNoteStore } from "./model/store/journal.js";
