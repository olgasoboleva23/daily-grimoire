// A task exists independently of its calendar dates.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { tasks } from "#/shared/db/tables.js";
import { MASTER } from "#/shared/config/paths.js";
import { t as tr } from "#/shared/i18n/index.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { TaskOccurrence } from "./taskOccurrence.js";
import { VariantProblem } from "./variant.js";
import { RepeatRule } from "./repeatRule.js";
import { TasksPluginLine } from "./tasksPluginLine.js";

const settingsStore = useSettingsStore();

export class Task extends RecordModel {
  static table = tasks;
  static scope = "tasks";

  // The store links the earliest open occurrence for panel actions.
  plan = null;

  get name() { return this.record.name ?? String(this.id); }
  get isArchived() { return !!this.record.archived; }
  get isPool() { return !!this.record.pool; }
  get isPaused() { return this.isRecurring && !this.plan; }
  get sourceKey() { return "task:" + this.id; }
  get text() { return this.title(this.currentVariant); }

  title(variant) {
    return variant ? `${this.name} · ${variant}` : this.name;
  }

  get area() { return this.record?.subtasks?.length ? null : this.record?.area ?? null; }
  get xp() { return settingsStore.xpMap[this.difficulty] ?? 0; }
  get hpStars() {
    return this.difficulty === "none" ? 0
      : settingsStore.difficulties.findIndex(d => d.key === this.difficulty) + 1;
  }
  get difficulty() {
    return this.record?.subtasks?.length ? "none" : this.record?.difficulty ?? null;
  }
  // "morning" | "evening"
  get daytime()    { return this.record?.daytime ?? null; }

  static contains(id, target, recordFor, visited = new Set()) {
    if (id === target) return true;
    if (visited.has(id)) return false;
    visited.add(id);
    return (recordFor(id)?.subtasks ?? [])
      .some(child => Task.contains(child, target, recordFor, visited));
  }

  static editedFields(fields, previous = undefined) {
    const { area, difficulty } = new Task({ ...previous, ...fields });

    return { ...fields, area, difficulty };
  }

  static daytimeMark(time) { return ({ morning: "🌅 ", evening: "🌙 " })[time] ?? ""; }
  static daytimeRank(time) { return ["morning", null, "evening"].indexOf(time); }

  // the key of its goal in the goals table ("workout")
  get goal()       { return this.record?.goal ?? null; }
  get rule() { return this.record.recurrence_rule ?? null; }
  get repeatRule() {
    const text = this.rule;

    return text === null ? null : new RepeatRule(text);
  }
  get isRecurring(){ return this.rule !== null; }
  get whenDone()   { return this.repeatRule?.whenDone ?? false; }
  get isBirthday() { return this.rule === "every year"; }
  // its sticker's file name
  get sticker()    { return this.record?.sticker ?? null; }
  get currentVariant() {
    return this.variants.length ? this.record.current_variant ?? this.variants[0] : null;
  }
  get nextVariant() {
    if (!this.variants.length) return null;
    const index = this.variants.indexOf(this.currentVariant);

    if (index < 0) throw new VariantProblem(tr("planning.tasks.chooseVariant"));
    return this.variants[(index + 1) % this.variants.length];
  }
  get variants()   { return this.record?.variants ?? []; }
  static nameKey = name => new TasksPluginLine(name).words.toLowerCase();

  // what the task window shows and sets: difficulty, area, daytime and the sticker
  get picks() {
    return {
      difficulty: this.difficulty, area: this.area,
      daytime: this.daytime, sticker: this.sticker,
      ...this.record?.subtasks?.length ? { subtasks: [...this.record.subtasks] } : {},
      ...this.record?.composition_mode === "steps" ? { composition_mode: "steps",
        steps: (this.record.steps ?? []).map(step => ({ ...step })) } : {},
      ...this.variants.length ? { variants: [...this.variants],
        current_variant: this.currentVariant } : {},
    };
  }
  firstDay(today) { return this.repeatRule?.firstDay(today) ?? null; }

  get dayGroup() {
    return ["morning", "evening"].includes(this.daytime) ? this.daytime : "other";
  }

  stickerUrl(name, app) {
    const file = name && app.metadataCache.getFirstLinkpathDest(name, MASTER);

    return file ? app.vault.getResourcePath(file) : null;
  }

  info(settings, app, occurrence = null) {
    const { area } = this;
    const text = occurrence?.text ?? this.text;

    return {
      key: occurrence?.sourceKey ?? this.sourceKey, area, color: settings.areaColors[area] ?? null,
      difficulty: this.difficulty, goal: !!this.goal, text,
      pool: !occurrence && this.isPool,
      daytime: (occurrence ?? this).isRecurring ? null : this.daytime,
      label: `${settings.areaIcons[area] ?? ""} ${text}`.trim(),
      sticker: this.stickerUrl(this.sticker, app),
    };
  }

  static earned(tasks) {
    let gold = 0;

    for (const t of tasks) {
      if (t.isDone)
        gold += settingsStore.difficulties.find(d => d.key === t.task.difficulty)?.gold ?? 0;
    }

    return gold;
  }

  nextVariantAfter(output, otherCopies = []) {
    if (!this.variants.length) return null;
    const done = output.filter(row => row.completed_on);
    const open = this.isRecurring ? output.filter(TaskOccurrence.isOpen) : [];

    if (!done.length) return null;
    if (open.length) {
      if (done.length !== 1 || open.length !== 1)
        throw new VariantProblem(tr("planning.tasks.ambiguousVariants", { id: this.id }));
      if (otherCopies.some(TaskOccurrence.isOpen))
        throw new VariantProblem(tr("planning.tasks.anotherOpenCopy"));
    } else if (output.length !== 1 || !done[0].date || this.isRecurring) return null;
    return this.nextVariant;
  }

  static findBySourceKey(key, tasks) {
    return tasks.find(task => task.sourceKey === key) ?? null;
  }
}
