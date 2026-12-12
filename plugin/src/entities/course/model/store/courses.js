import { Store } from "#/shared/lib/store.js";
import { Course } from "../course.js";
import { readCourses } from "../../operation/course.js";

class CourseStore extends Store {
  constructor() {
    super({ state: { courses: [] } });
  }

  watch() {
    Course.watch(courses => { this.state.courses = courses; },
      () => { this.state.courses = []; }, readCourses);
  }
}

const courseStore = new CourseStore();
courseStore.watch();

export const useCourseStore = () => courseStore.state;
