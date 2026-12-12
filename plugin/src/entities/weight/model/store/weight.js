import { ref } from "vue";
import { Collection } from "#/shared/db/collection.js";

// Each open card reloads its own window after a saved or synced measurement changes.
export const weightRevision = ref(0);

Collection.watch({ scope: "weight", onChange: () => { weightRevision.value++; } });
