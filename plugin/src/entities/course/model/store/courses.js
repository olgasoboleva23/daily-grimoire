import { Store } from "#/shared/lib/store.js";
import { Course } from "../course.js";

class CourseStore extends Store {
  watch() {
    Course.watch(courses => { this.state.courses = courses; },
      () => { this.state.courses = []; });
  }
}

const courseStore = new CourseStore({ state: { courses: [] } });
courseStore.watch();

export const useCourseStore = () => courseStore.state;
