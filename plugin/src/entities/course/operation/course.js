// Create a medication course and apply validated edits, dose marks and notes to the latest record.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { fail } from "#/shared/lib/check.js";
import { todayYmd } from "#/shared/lib/dates.js";
import * as contract from "../contract/course.js";
import { Course } from "../model/course.js";
import { courses } from "../model/repository/courses.js";

class CourseOperations extends RecordOperations {
  missingRecordMessage = "that course is gone";

  setCourseArchived = async (id, archived) =>
    await this.repository.setArchived(id, archived) || this.say(this.missingRecordMessage);

  changeSchedule(id, check, write) {
    return this.repository.withSchedule(id, (orm, record) =>
      this.apply(this.checkRecord(record, check, {}), value => write(orm, value, record)));
  }

  createCourse = async values => {
    const result = contract.course(values);

    return this.apply(result, value =>
      this.repository.add(contract.courseOf(value, todayYmd())));
  };

  saveCourse = async (id, values, before) => {
    let status = "gone";
    const check = record => {
      if (!RecordOperations.matches(contract.formValues(record), before)) {
        status = "changed";
        return fail("the course changed meanwhile: open its window again");
      }

      status = null;
      return contract.course(values);
    };

    const saved = await this.changeSchedule(id, check, (orm, value, record) =>
      this.repository.saveSchedule(orm, id, contract.edited(record, value)));

    return saved ? "saved" : status;
  };

  markDose = (id, date, key, mark) => {
    const check = record => contract.mark(new Course(record, id), { date, key, mark });

    return this.changeSchedule(id, check, (orm, value) => this.repository.saveMark(orm, id, value));
  };

  setDayNote = (id, date, text) => {
    const check = record => contract.dayNote(new Course(record, id), { date, text });

    return this.changeSchedule(id, check, (orm, value) =>
      this.repository.saveDayNote(orm, id, value));
  };
}

export const { createCourse, saveCourse, markDose, setDayNote, setCourseArchived } =
  new CourseOperations(courses);
