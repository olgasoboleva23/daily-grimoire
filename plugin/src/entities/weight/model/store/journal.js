import { ref } from "vue";
import { Collection } from "#/shared/db/collection.js";

// Open dashboards and Food pages reload their own date ranges after a journal change.
export const journalRevision = ref(0);

Collection.watch({ scope: "journals", onChange: () => { journalRevision.value++; } });
