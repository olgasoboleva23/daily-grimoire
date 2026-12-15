// Calendar tasks get their identity and shared fields from SQLite. Tasks uses due for the plan.
import { t as tr } from "#/shared/i18n/index.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { diffDays } from "#/shared/lib/dates.js";
import groupBy from "lodash/groupBy.js";
import * as contract from "../contract/task.js";
import { VariantProblem } from "./variant.js";
import { RepeatRule } from "./repeatRule.js";
import { parseNote } from "#/shared/lib/noteLines.js";
import { TasksPluginLine } from "./tasksPluginLine.js";
import { Model } from "#/shared/lib/model.js";

const lineOf = t => `- [${t.status}] ${t.text}`;

const settingsStore = useSettingsStore();

export class Task extends Model {
  constructor(line, src = null, rec = null) {
    super(rec, src?.id ?? null);
    this.native = line;
    this.src = src;
  }
  get rec() { return this.record; }
  get fields() { return new TasksPluginLine(this.line).fields; }
  get words() { return new TasksPluginLine(this.line).words; }
  get isOpen() { return this.status === " "; }
  get isDone() { return /^[xX]$/.test(this.status ?? ""); }
  get name() { return this.rec?.name ?? this.words; }
  get key() { return this.id ?? this.words.toLowerCase(); }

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
    const tasks = items.map(item => {
      const line = item.row ? null : lineOf(item);

      return new Task(line, item, records.get(item.id) ?? null);
    }).filter(task => !(task.isOpen && task.isArchived));
    const scheduled = tasks.filter(task => task.isOpen && task.date && task.variants.length)
      .sort((a, b) => a.date.localeCompare(b.date) || a.src.line - b.src.line);
    const offsets = new Map();

    for (const task of scheduled) {
      const offset = offsets.get(task.id) ?? 0;

      task.variantOffset = offset;
      offsets.set(task.id, offset + 1);
    }

    return tasks;
  }

  static card(id, rec, path, plan = undefined) {
    return new Task(null, { id, path, card: true, plan, pool: !!rec.pool }, rec);
  }

  get line() {
    return this.native ?? TasksPluginLine.format(this.id, this.src.row ?? {}, this.rule);
  }
  set line(value) { this.native = value; }

  get status() {
    if (this.native != null) return new TasksPluginLine(this.native).status;
    const row = this.src.row;

    return row?.completed_on ? "x" : row?.skipped_on ? "-" : " ";
  }

  get isArchived() { return !!this.rec?.archived; }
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
  get rule() {
    if (this.native != null) return this.fields.repeat ?? null;
    return this.src.parent == null ? this.rec?.recurrence_rule ?? null : null;
  }
  get repeatRule() {
    const text = this.rule;

    return text === null ? null : new RepeatRule(text);
  }
  get isRecurring(){ return this.rule !== null; }
  get whenDone()   { return this.repeatRule?.whenDone ?? false; }
  get isBirthday() { return this.rule === "every year"; }
  get date() {
    if (this.native != null) return this.fields.due ?? null;
    return this.src.row?.date ?? this.src.plan?.date ?? null;
  }
  get doneOn() { return this.native == null ? this.src.row?.completed_on ?? null : this.fields.completion ?? null; }
  get skippedOn() {
    return this.native == null ? this.src.row?.skipped_on ?? null : this.fields.cancelled ?? null;
  }
  // a 🔁 task with its dates dropped
  get isPaused()   { return this.isOpen && this.isRecurring && !this.date; }
  // ⏭ this time: a dated open 🔁 task
  get canSkip() {
    return this.isOpen && (this.isRecurring || this.src?.parent != null) && !!this.date;
  }
  // open, its day gone by
  overdueDays(today) {
    return this.isOpen && this.date ? Math.max(0, diffDays(today, this.date)) : 0;
  }
  isOverdue(today) { return this.overdueDays(today) > 0; }
  // its sticker's file name
  get sticker()    { return this.rec?.sticker ?? null; }
  get current_variant(){
    return this.variants.length ? this.rec?.current_variant ?? this.variants[0] : null;
  }
  get variants()   { return this.rec?.variants ?? []; }
  variantOffset = 0;
  get plannedVariant() {
    const { variants, current_variant } = this;
    const index = variants.indexOf(current_variant);

    return index < 0 ? current_variant : variants[(index + this.variantOffset) % variants.length];
  }
  get text()       {
    const variant = this.isOpen && this.plannedVariant;

    return variant ? `${this.name} · ${variant}` : this.name;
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
      ...this.rec?.composition_mode === "steps" ? { composition_mode: "steps",
        steps: (this.rec.steps ?? []).map(step => ({ ...step })) } : {},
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
    if (this.src.card) return "task:" + this.id;
    // A calendar projection shares its real parent's source but has its own task ID.
    return this.src.occurrence ? [this.src.occurrence, this.key].join("\n")
      : [this.src.path, this.src.status, this.line].join("\n");
  }

  stickerUrl(name, app) {
    const file = name && app.metadataCache.getFirstLinkpathDest(name, this.src.path);

    return file ? app.vault.getResourcePath(file) : null;
  }

  info(settings, app) {
    const { area, src } = this;

    return {
      key: this.sourceKey, area, color: settings.areaColors[area] ?? null,
      difficulty: this.difficulty, goal: !!this.goal, text: this.text,
      pool: !!src.pool,
      daytime: this.isRecurring ? null : this.daytime,
      label: `${settings.areaIcons[area] ?? ""} ${this.text}`.trim(),
      sticker: this.stickerUrl(this.sticker, app),
    };
  }

  static earned(tasks) {
    let gold = 0;

    for (const t of tasks) {
      if (t.isDone) gold += settingsStore.difficulties.find(d => d.key === t.difficulty)?.gold ?? 0;
    }

    return gold;
  }

  nextVariantAfter(after, otherCopies = []) {
    const { variants } = this;

    if (!variants.length || !this.isOpen || !after) return null;
    const lines = after.split("\n"), tasks = lines.map(l => new Task(l));
    const done = tasks.filter(t => t.isDone);
    const open = tasks.filter(t => t.isOpen && t.isRecurring);

    if (!done.length) return null;
    if (open.length) {
      if (done.length !== 1 || open.length !== 1)
        throw new VariantProblem(tr("planning.tasks.ambiguousVariants", { id: this.id }));
      if (otherCopies.some(row => !row.completed_on && !row.skipped_on))
        throw new VariantProblem(tr("planning.tasks.anotherOpenCopy"));
    } else if (tasks.length !== 1 || !done[0].date || done[0].isRecurring) return null;
    const variant = this.current_variant;
    const result = contract.variants(variants, variant);

    if (!result.valid) throw new VariantProblem(result.problem);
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
}
