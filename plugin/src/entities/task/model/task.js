// One task: its line in the Tasks plugin's Dataview format (status, rule, dates) and the
// plugin's own part, its record in tasks.json (name, difficulty, area, daytime, goal, sticker,
// after), found by the line's id. What it is (getters) and how to change its line (methods that
// return the new line; widgets write it). The only place that knows the format:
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
import { addDays, diffDays } from "#/shared/lib/dates.js";
import { projectRepeats } from "./repeat.js";
import { ANY, FIELD, LineItem, lineOf, withField } from "#/shared/lib/lineItem.js";

// the fields that put a task on a day
const DATES = ["due", "scheduled", "start"];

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
  // a new open line: its text (an id, or a name for the Tasks dialog) and the day it was made
  static created = (text, today) => new Task(`- [ ] ${text} [created:: ${today}]`);
  // the same copy: its words, status and day (not its done copy, nor another day's)
  sameAs(other) {
    return this.key === other.key && this.status === other.status && this.date === other.date;
  }

  // ── edits: each returns the new line ──
  // set or clear the date of an open task: one date, due (an old scheduled goes)
  setDue(date) {
    if (!this.isOpen) return this.line;
    const base = withField(this.line, "scheduled", null);

    return withField(base, "due", date || null);
  }
  // put it on `date` as done (completion) or open and due that day (due, none for null). A 🔁
  // rule is left as is: no next copy is made here. To tick an open 🔁 task, go through the Tasks
  // plugin's toggle, then backdateDone.
  place(date, done) {
    if (!ANY.test(this.line)) return this.line;
    const base = withField(this.line, "completion", null)
      .replace(/^(\s*- \[)./, `$1${done ? "x" : " "}`);

    return done ? withField(base, "completion", date) : new Task(base).setDue(date);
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
  // the line with its id swapped for `name`: what the Tasks plugin's dialog shows and edits
  named(name) {
    const box = this.line.match(ANY)?.[0];

    if (!box) return this.line;   // no checkbox: nothing to name
    return [`${box} ${name}`, ...this.line.match(FIELD) ?? []]
      .join(" ");
  }
  // the dialog's result back: its words are the new name, the line gets `id` again (a 🔁 task
  // set to done there comes back as two lines, the next copy and the done one: each gets it)
  static unnamed(result, id) {
    const lines = result.split("\n").filter(l => ANY.test(l)).map(l => new Task(l));

    return { name: lines[0].words, line: lines.map(t => t.named(id)).join("\n") };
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
  // pause: drop its scheduled, due and start dates (it leaves the calendar). Resume: due on the
  // first day from today its rule allows (firstDay; none: today. ponytail: "every month on the
  // 1st" resumes today too)
  pause() { return DATES.reduce((l, k) => withField(l, k, null), this.line); }
  togglePause(today) { return this.isPaused ? this.resume(today) : this.pause(); }
  resume(today) { return withField(this.pause(), "due", this.firstDay(today) ?? today); }

  // ── the Tasks plugin's output of ticking a task today (the done line, plus the next copy of a 🔁
  // task) ── as if ticked on `date`: completion moves there, and a "when done" next copy moves back
  // with it
  static backdateDone(toggled, date, today) {
    const shift = diffDays(date, today);

    return toggled.split("\n").map(l => {
      const task = new Task(l);

      if (task.isDone) return task.place(date, true);
      if (!task.isOpen || !task.whenDone) return l;
      // A weekly weekday rule must stay on those weekdays when completion is backdated.
      // Shift start/scheduled/due together so their relative distances are retained.
      const weekday = /^every week on /i.test(task.rule) && task.date;
      const delta = weekday ? diffDays(task.firstDay(addDays(date, 1)), task.date) : shift;

      return l.replace(FIELD, (m, k, d) =>
        DATES.includes(k) ? `[${k}:: ${addDays(d, delta)}]` : m);
    }).join("\n");
  }
  // as a skip of this time: the done line turns cancelled ("- [-] … [cancelled:: date]"),
  // so the rule
  // moves on but nothing counts as done. `from` (today, for a missed copy): the next copy is due
  // on the first day from it the rule allows, not the one after the missed date (could be in the
  // past)
  static skipLines(toggled, from = null) {
    return toggled.split("\n").map(l => {
      if (/^\s*- \[x\]/.test(l))
        return l.replace(/^(\s*- \[)x/, "$1-").replace("[completion:: ", "[cancelled:: ");
      const day = from && new Task(l).isOpen && new Task(l).firstDay(from);

      return day ? new Task(l).setDue(day) : l;
    }).join("\n");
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
