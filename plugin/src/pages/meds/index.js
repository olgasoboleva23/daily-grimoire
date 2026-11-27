// Meds page view, data loader and changes that refresh it.
import { COURSES } from "#/shared/config/index.js";
import View, { loadMeds } from "./ui/index.vue";

export default {
  view: View, load: loadMeds, watches: [COURSES],
};

export { pickCourse } from "./ui/pickCourse.js";
