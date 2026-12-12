import { Store } from "#/shared/lib/store.js";
import { Course } from "../course.js";

class CourseStore extends Store {
  constructor() {
    super({ state: { courses: [] } });
    Course.watch(courses => { this.state.courses = courses; },
      () => { this.state.courses = []; });
  }
}

const courseStore = new CourseStore();

export const useCourseStore = () => courseStore.state;
