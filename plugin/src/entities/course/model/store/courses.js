import { ref } from "vue";
import { Collection } from "#/shared/db/collection.js";

export const courseRevision = ref(0);

Collection.watch({ scope: "courses", onChange: () => { courseRevision.value++; } });
