// One task: its line in the Tasks plugin's Dataview format (status, rule, dates) and the
// plugin's own part, its record in tasks.json (name, difficulty, area, daytime, goal, sticker,
// after), found by the line's id. The model reads these native fields:
//   - [ ] / [x] done / [-] skipped · t12 (its id: the record's key)
//   fields [key:: value]: repeat (the rule, up to its ]) · due · scheduled (wins over due) · start
//   · completion · cancelled · created
// No Obsidian globals (tested by tests/task.test.mjs).
// taskStore provides Task instances. Their src keeps the file path and line number.
// Task.of(item) wraps a parsed item; new Task(line, null, rec) reads a raw line.
// A pool item is a record with pool: true, no line; its copies on the days are ordinary tasks with
// its id.
import config from "#/shared/config/index.js";
import * as contract from "../contract/task.js";
import { VariantProblem } from "./variant.js";
import { nextId } from "#/shared/lib/ids.js";
import { addDays } from "#/shared/lib/dates.js";
import { projectRepeats } from "./repeat.js";
import { LineItem, lineOf } from "#/shared/lib/lineItem.js";

export class Task extends LineItem {
  static ID = /^t\d+(?=\s|$)/;   // the line's first word
  // a pool item: its id, no checkbox
  static of(t) { return new Task(t.pool ? `- ${t.id}` : lineOf(t), t, t.rec ?? null); }

  get isPool() { return !!this.src?.pool; }
  get isSkipped()  { return this.status === "-"; }
  get area()       { return this.rec?.area ?? null; }   // "body"
  get xp() { return config.xpMap[this.difficulty] ?? 0; }
  get hpStars() {
    return this.difficulty === "none" ? 0
      : config.difficulties.findIndex(d => d.key === this.difficulty) + 1;
  }
  get difficulty() { return this.rec?.difficulty ?? null; }
  // the id it follows, or several ids (whichever is present on the day)
  get after()      { return this.rec?.after ?? null; }
  // "morning" | "evening"
  get daytime()    { return this.rec?.daytime ?? null; }
  static daytimeMark(time) { return ({ morning: "🌅 ", evening: "🌙 " })[time] ?? ""; }
  static daytimeRank(time) { return ["morning", null, "evening"].indexOf(time); }

  // the key of its goal in goals.json ("workout")
  get goal()       { return this.rec?.goal ?? null; }
  get rule()       { return this.fields.repeat ?? null; }
  get isRecurring(){ return this.rule !== null; }
  get whenDone()   { return /when done$/.test(this.rule ?? ""); }
  get isBirthday() { return this.rule === "every year"; }
  get date()       { return this.fields.scheduled ?? this.fields.due ?? null; }   // the day it's on
  get skippedOn()  { return this.fields.cancelled ?? null; }
  get created()    { return this.fields.created ?? null; }
  // a 🔁 task with its dates dropped
  get isPaused()   { return this.isOpen && this.isRecurring && !this.date; }
  // ⏭ this time: a dated open 🔁 task
  get canSkip()    { return this.isOpen && this.isRecurring && !!this.date; }
  // open, its day gone by
  isOverdue(today) { return this.isOpen && !!this.date && this.date < today; }
  // its sticker's file name
  get sticker()    { return this.rec?.sticker ?? null; }
  get currVariant(){
    return this.variants.length ? this.rec?.currVariant ?? this.variants[0] : null;
  }
  get variants()   { return this.rec?.variants ?? []; }
  get text()       {
    return this.isOpen && this.currVariant ? `${this.name} · ${this.currVariant}` : this.name;
  }
  // a name compared with another: its words (not an id, even if it looks like one), lowercased
  static nameKey = name => new Task(`- [ ] ${name}`).words.toLowerCase();
  // the same copy: its words, status and day (not its done copy, nor another day's)
  sameAs(other) {
    return this.key === other.key && this.status === other.status && this.date === other.date;
  }

  // what the task window shows and sets: difficulty, area, daytime and the sticker
  get picks() {
    return {
      difficulty: this.difficulty, area: this.area,
      daytime: this.daytime, sticker: this.sticker,
      ...this.variants.length ? { variants: [...this.variants],
        currVariant: this.currVariant } : {},
    };
  }
  // the first day from `today` its rule allows: a weekday rule ("every week on Monday, …") its
  // next such day (today included), an interval rule ("every 3 days [when done]") today, any
  // other (the 1st, a year) none: the rule's own next is right
  firstDay(today) {
    const rule = this.rule ?? "";

    if (/^every (\d+ )?weeks? on /i.test(rule))
      return projectRepeats(rule, addDays(today, -1), addDays(today, 30))[0] ?? today;
    return /^every (\d+ )?(day|week|month)s?( when done)?$/i.test(rule) ? today : null;
  }
  get dayGroup() {
    if (!this.isRecurring) return "one";
    return ["morning", "evening"].includes(this.daytime) ? this.daytime : "other";
  }

  canReorder(other) {
    return !!this.id && !!other.id && this.id !== other.id && this.src.parent === other.src.parent
      && this.dayGroup === other.dayGroup && this.daytime === other.daytime
      && !this.after && !other.after;
  }

  get sourceState() { return this.src.pool ? "p" : this.src.status; }

  get sourceKey() { return [this.src.path, this.src.line, this.sourceState, this.key].join("|"); }

  info(config, app) {
    const { area, src } = this;
    const stickerFile = this.sticker
      && app.metadataCache.getFirstLinkpathDest(this.sticker, src.path);

    return {
      key: this.sourceKey, area, color: config.areaColors[area] ?? null,
      difficulty: this.difficulty, goal: !!this.goal, text: this.text,
      pool: !!src.pool,
      daytime: this.isRecurring ? null : this.daytime,   // a 🔁 task's is its box heading's
      label: `${config.areaIcons[area] ?? ""} ${this.text}`.trim(),
      sticker: stickerFile ? app.vault.getResourcePath(stickerFile) : null,
    };
  }

  static earned(tasks) {
    let gold = 0;

    for (const t of tasks) {
      if (t.isDone) gold += config.difficulties.find(d => d.key === t.difficulty)?.gold ?? 0;
    }

    return gold;
  }

  nextVariantAfter(after, others = []) {
    const { variants } = this;

    if (!variants.length || !this.isOpen || !after) return null;
    const lines = after.split("\n"), tasks = lines.map(l => new Task(l));
    const done = tasks.filter(t => t.id === this.id && t.isDone);
    const open = tasks.filter(t => t.id === this.id && t.isOpen && t.isRecurring);

    if (!done.length || !open.length) return null;
    const variant = this.currVariant;
    const result = contract.variants(variants, variant);

    if (!result.valid) throw new VariantProblem(result.problem);
    if (done.length !== 1 || open.length !== 1)
      throw new VariantProblem(`Ambiguous variant copies for ${this.id}`);
    if (others.some(l => {
      const t = new Task(l);

      return t.isOpen && t.id === this.id;
    })) throw new VariantProblem("Task has another open copy; resolve it before completing");
    return variants[(variants.indexOf(variant) + 1) % variants.length];
  }

  static historyOf(list) {
    const by = new Map();

    for (const t of list) {
      const h = by.get(t.key) ?? { count: 0, last: "" }, on = t.doneOn ?? t.skippedOn ?? "";

      by.set(t.key, { count: h.count + 1, last: on > h.last ? on : h.last });
    }

    return by;
  }

  static findBySourceKey(key, tasks) {
    const [path, line, state, ...rest] = String(key).split("|");

    if (!rest.length) return null;
    const text = rest.join("|"), want = Number(line);
    const same = tasks.filter(t => t.src.path === path && t.sourceState === state
      && t.key === text);

    const distance = task => Math.abs(task.src.line - want);

    return same.sort((a, b) => distance(a) - distance(b))[0] ?? null;
  }

  static newId = (records, tasks = []) =>
    nextId("t", [...records.keys(), ...tasks.map(t => Task.of(t).id).filter(Boolean)]);
}
