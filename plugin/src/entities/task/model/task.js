// One task: its line in the Tasks plugin's Dataview format (status, rule, dates) and the
// plugin's own part, its record in SQLite (name, difficulty, area, daytime, goal, sticker,
// subtasks), found by the line's id. The model reads these native fields:
//   - [ ] / [x] done / [-] skipped · t12 (its id: the record's key)
//   fields [key:: value]: repeat (the rule, up to its ]) · due · scheduled (wins over due) · start
//   · completion · cancelled · created
// No Obsidian globals (tested by tests/task.test.mjs).
// taskStore provides Task instances. Their src keeps the file path and line number.
// Task.of(item) wraps a parsed item; new Task(line, null, rec) reads a raw line.
// A pool item is a record with pool: true, no line; its copies on the days are ordinary tasks with
// its id.
import { settingsStore } from "#/shared/config/index.js";
import groupBy from "lodash/groupBy.js";
import * as contract from "../contract/task.js";
import { VariantProblem } from "./variant.js";
import { nextId } from "#/shared/lib/ids.js";
import { RepeatRule } from "./repeatRule.js";
import { parseNote } from "#/shared/lib/noteLines.js";
import { LineItem, lineOf } from "#/shared/lib/lineItem.js";

export class Task extends LineItem {
  static ID = /^t\d+(?=\s|$)/;   // the line's first word
  // a pool item: its id, no checkbox
  static of(t) { return new Task(t.pool ? `- ${t.id}` : lineOf(t), t, t.rec ?? null); }

  static itemsFrom(path, text) {
    const items = parseNote(path, text ?? "");
    const siblings = groupBy(items, item => [item.parent, item.raw].join("\n"));
    const byLine = new Map();

    for (const copies of Object.values(siblings)) {
      if (copies.length < 2) continue;
      // Moving an identical sibling into this line must not redirect a pending click.
      copies.forEach((item, i) => { item.duplicate = `\n${copies.length}:${i}:${item.line}`; });
    }

    for (const item of items) {
      item.occurrence = `${byLine.get(item.parent) ?? path}\n${item.raw}${item.duplicate ?? ""}`;
      byLine.set(item.line, item.occurrence);
    }

    return items.filter(item => item.status !== null);
  }

  static occurrences(items, records) {
    return items.map(item => {
      const line = lineOf(item);

      return new Task(line, item, records.get(Task.idOf(line)) ?? null);
    }).filter(task => !(task.isOpen && task.isArchived));
  }

  static fromArchive(id, rec, path) {
    const lines = rec.archived.map(block => block.split("\n", 1)[0]);
    const line = lines.find(copy => new Task(copy).isRecurring) ?? lines[0];

    return new Task(line ?? `- ${id}`, { id, path, pool: !line && !!rec.pool,
      status: "archived" }, rec);
  }

  get isArchived() { return Array.isArray(this.rec?.archived); }
  get isPool() { return !!this.src?.pool; }
  get isSkipped()  { return this.status === "-"; }
  get area()       { return contract.areaOf(this.rec); }   // "body"
  get xp() { return settingsStore.xpMap[this.difficulty] ?? 0; }
  get hpStars() {
    return this.difficulty === "none" ? 0
      : settingsStore.difficulties.findIndex(d => d.key === this.difficulty) + 1;
  }
  get difficulty() { return contract.difficultyOf(this.rec); }
  // "morning" | "evening"
  get daytime()    { return this.rec?.daytime ?? null; }
  static contains(id, target, recordFor, visited = new Set()) {
    if (id === target) return true;
    if (visited.has(id)) return false;
    visited.add(id);
    return (recordFor(id)?.subtasks ?? [])
      .some(child => Task.contains(child, target, recordFor, visited));
  }

  static daytimeMark(time) { return ({ morning: "🌅 ", evening: "🌙 " })[time] ?? ""; }
  static daytimeRank(time) { return ["morning", null, "evening"].indexOf(time); }

  // the key of its goal in the goals table ("workout")
  get goal()       { return this.rec?.goal ?? null; }
  get rule()       { return this.fields.repeat ?? null; }
  get repeatRule() {
    const text = this.rule;

    return text === null ? null : new RepeatRule(text);
  }
  get isRecurring(){ return this.rule !== null; }
  get whenDone()   { return this.repeatRule?.whenDone ?? false; }
  get isBirthday() { return this.rule === "every year"; }
  get date()       { return this.fields.scheduled ?? this.fields.due ?? null; }   // the day it's on
  get skippedOn()  { return this.fields.cancelled ?? null; }
  get created()    { return this.fields.created ?? null; }
  // a 🔁 task with its dates dropped
  get isPaused()   { return this.isOpen && this.isRecurring && !this.date; }
  // ⏭ this time: a dated open 🔁 task
  get canSkip() {
    return this.isOpen && (this.isRecurring || this.src?.parent != null) && !!this.date;
  }
  // open, its day gone by
  isOverdue(today) { return this.isOpen && !!this.date && this.date < today; }
  // its sticker's file name
  get sticker()    { return this.rec?.sticker ?? null; }
  get current_variant(){
    return this.variants.length ? this.rec?.current_variant ?? this.variants[0] : null;
  }
  get variants()   { return this.rec?.variants ?? []; }
  get text()       {
    return this.isOpen && this.current_variant ? `${this.name} · ${this.current_variant}` : this.name;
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
      ...this.rec?.subtasks?.length ? { subtasks: [...this.rec.subtasks] } : {},
      ...this.variants.length ? { variants: [...this.variants],
        current_variant: this.current_variant } : {},
    };
  }
  firstDay(today) { return this.repeatRule?.firstDay(today) ?? null; }

  get dayGroup() {
    return ["morning", "evening"].includes(this.daytime) ? this.daytime : "other";
  }

  canReorder(other) {
    return !!this.id && !!other.id && this.id !== other.id && this.src.parent === other.src.parent
      && this.dayGroup === other.dayGroup;
  }

  get sourceKey() {
    // A calendar projection shares its real parent's source but has its own task ID.
    return this.src.occurrence ? [this.src.occurrence, this.key].join("\n")
      : [this.src.path, this.src.status, this.line].join("\n");
  }

  info(settings, app) {
    const { area, src } = this;
    const stickerFile = this.sticker
      && app.metadataCache.getFirstLinkpathDest(this.sticker, src.path);

    return {
      key: this.sourceKey, area, color: settings.areaColors[area] ?? null,
      difficulty: this.difficulty, goal: !!this.goal, text: this.text,
      pool: !!src.pool,
      daytime: this.isRecurring ? null : this.daytime,
      label: `${settings.areaIcons[area] ?? ""} ${this.text}`.trim(),
      sticker: stickerFile ? app.vault.getResourcePath(stickerFile) : null,
    };
  }

  static earned(tasks) {
    let gold = 0;

    for (const t of tasks) {
      if (t.isDone) gold += settingsStore.difficulties.find(d => d.key === t.difficulty)?.gold ?? 0;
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
    const variant = this.current_variant;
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
    return tasks.find(task => task.sourceKey === key) ?? null;
  }

  static newId = (records, tasks = []) =>
    nextId("t", [...records.keys(), ...tasks.map(t => Task.of(t).id).filter(Boolean)]);
}
