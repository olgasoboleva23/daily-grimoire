// Create a medication course and apply validated edits, dose marks and notes to the latest record.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { fail, ok } from "#/shared/lib/check.js";
import { todayYmd } from "#/shared/lib/dates.js";
import * as contract from "../contract/course.js";
import { Course } from "../model/course.js";
import { courses } from "../model/repository/courses.js";

function withMark(record, { date, key, mark }) {
  const marks = { ...record.marks }, day = { ...marks[date] };

  if (mark === "☐") delete day[key];
  else day[key] = mark;
  if (Object.keys(day).length) marks[date] = day;
  else delete marks[date];
  return { ...record, marks };
}

function withDayNote(record, { date, text }) {
  const dayNotes = { ...record.dayNotes };

  if (text) dayNotes[date] = text;
  else delete dayNotes[date];
  return { ...record, dayNotes };
}

class CourseOperations extends RecordOperations {
  missingRecordMessage = "that course is gone";

  setCourseArchived = (id, archived) => this.change(id, ok, record => ({ ...record, archived }));

  createCourse = async values => {
    const result = contract.course(values);

    return this.apply(result, value =>
      this.repository.add(contract.courseOf(value, todayYmd()), "c"));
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

    const saved = await this.change(id, check, contract.edited);

    return saved ? "saved" : status;
  };

  markDose = (id, date, key, mark) => {
    const check = record => contract.mark(new Course(record, id), { date, key, mark });

    return this.change(id, check, withMark);
  };

  setDayNote = (id, date, text) => {
    const check = record => contract.dayNote(new Course(record, id), { date, text });

    return this.change(id, check, withDayNote);
  };
}

export const { createCourse, saveCourse, markDose, setDayNote, setCourseArchived } =
  new CourseOperations(courses);
