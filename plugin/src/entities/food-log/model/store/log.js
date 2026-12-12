import { ref } from "vue";
import { Collection } from "#/shared/db/collection.js";

// Each open Food page reloads its own selected week after a saved or synced change.
export const foodLogRevision = ref(0);

Collection.watch({ scope: "food", onChange: () => { foodLogRevision.value++; } });

export const foodSettingsRevision = ref(0);

Collection.watch({ scope: "food-settings", onChange: () => { foodSettingsRevision.value++; } });
