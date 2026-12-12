// Meds page view, data loader and changes that refresh it.
import { courseRevision } from "#/entities/course/index.js";
import View, { loadMeds } from "./ui/index.vue";

export default {
  view: View, load: loadMeds, stores: [courseRevision],
};

export { pickCourse } from "./ui/pickCourse.js";
