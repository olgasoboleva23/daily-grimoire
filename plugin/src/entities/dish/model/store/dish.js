import { ref } from "vue";
import { Collection } from "#/shared/db/collection.js";

export const dishRevision = ref(0);

Collection.watch({ scope: "dishes", onChange: () => { dishRevision.value++; } });
