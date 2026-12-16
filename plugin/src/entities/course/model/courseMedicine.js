// One medicine prescribed in a course, with its dose, schedule and display label.
import { t } from "#/shared/i18n/index.js";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { course_medicines } from "#/shared/db/index.js";
import { rangesOf } from "#/shared/lib/ranges.js";

export const WHEN = { morning: ["☀️"], day: ["🌤"], evening: ["🌙"] };

export const TIME_KEYS = ["morning", "day", "evening"];

export const MEAL_TEXT = {
  before: t("widgets.course.before"), after: t("widgets.course.after"),
  sleep: t("widgets.course.bedtime"),
};

export class CourseMedicine extends RecordModel {
  static scope = "courses";
  static table = course_medicines;

  static parse(typed) {
    const words = typed.trim().split(/\s+/), at = words.findIndex(w => /^\d/.test(w));

    if (at < 0) return [words.join(" "), ""];
    return [words.slice(0, at).join(" "), words.slice(at).join(" ")];
  }

  static codesOf(groups) {
    const taken = new Set();

    return groups.map(g => {
      const name = CourseMedicine.parse(g.name)[0].toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
      const base = name.slice(0, 2) || g.name.slice(0, 2);
      let code = [...name.slice(1)].map(c => name[0] + c).find(c => !taken.has(c)) ?? base;

      for (let i = 2; taken.has(code); i++) code = base + i;
      taken.add(code);
      return code;
    });
  }

  get name() { return CourseMedicine.parse(this.record.name)[0]; }
  get dose() { return this.record.dose?.trim() || CourseMedicine.parse(this.record.name)[1]; }
  get times() {
    const times = this.record.times ?? [];

    return times.flatMap(t => WHEN[t] ?? []);
  }
  get meal() { return MEAL_TEXT[this.record.meal] ?? ""; }
  get ranges() { return rangesOf(this.record); }
}
