// One occurrence and its children. The same ID can appear independently on another date.
import { Task } from "./task.js";
import * as taskLine from "./taskLine.js";
import { withField } from "#/shared/lib/lineItem.js";

export class TaskGroup extends Task {
  constructor({ raw, task_id }, children = []) {
    super(raw, { id: task_id });
    this.children = children;
  }

  get indent() { return this.line.match(/^\s*/)[0]; }

  static at(lines, index) {
    const items = Task.itemsFrom("", lines.map(row => row.raw).join("\n"));
    const byLine = new Map(items.map(item => [item.line, item]));
    const parents = [];
    let item = byLine.get(index);

    while (item && byLine.has(item.parent)) {
      parents.push(item.parent);
      item = byLine.get(item.parent);
    }

    const start = item?.line ?? index;
    const nodes = new Map([[start, new TaskGroup(lines[start])]]);
    let end = start + 1;

    for (; end < lines.length; end++) {
      const parent = nodes.get(byLine.get(end)?.parent);

      if (!parent) break;
      const child = new TaskGroup(lines[end]);
      parent.children.push(child);
      nodes.set(end, child);
    }

    return { start, end, selected: nodes.get(index), parents: parents.map(i => nodes.get(i)) };
  }

  static fromRecord(line, id, records, ancestors = new Set()) {
    const group = new TaskGroup({ raw: line, task_id: id });

    if (!id || ancestors.has(id)) return group;
    const path = new Set([...ancestors, id]);

    for (const child of records[id]?.subtasks ?? []) {
      if (records[child] && !records[child].archived && !path.has(child))
        group.children.push(TaskGroup.fromRecord(group.childLine(child), child, records, path));
    }

    return group;
  }

  childLine(id) {
    let line = this.indent + "    - [ ] " + id;

    if (this.date) line = taskLine.setDue(line, this.date);
    if (this.isDone) return taskLine.place(line, this.doneOn, true);
    if (this.isSkipped) return withField(line.replace("[ ]", "[-]"), "cancelled", this.skippedOn);
    return line;
  }

  toRows(removeIndent = 0) {
    const children = this.children.flatMap(ch => ch.toRows(removeIndent));

    return [{ raw: this.line.slice(removeIndent), task_id: this.id }, ...children];
  }

  copy(raw = this.line) {
    return new TaskGroup({ raw, task_id: this.id }, this.children.map(ch => ch.copy()));
  }

  history() { return this.isOpen ? this.children.flatMap(ch => ch.history()) : [this]; }

  followParent(parent, close) {
    if (!this.isOpen) return [];
    if (close && parent.isDone) {
      this.line = taskLine.place(this.line, parent.doneOn, true);
    } else if (close && parent.isSkipped) {
      this.line = withField(this.line.replace("[ ]", "[-]"), "cancelled", parent.skippedOn);
    } else this.line = taskLine.setDue(this.line, parent.date);
    const completed = this.children.flatMap(child => child.followParent(parent, close));

    return close && parent.isDone ? [this.id, ...completed] : completed;
  }

  syncChildren(records) {
    const ids = records[this.id]?.subtasks ?? [];
    const existing = new Map(this.children.map(child => [child.id, child]));
    const detached = [...existing.values()].filter(child => !ids.includes(child.id))
      .flatMap(child => child.history());
    this.children = ids.filter(id => records[id] && (!records[id].archived ||
      (existing.has(id) && !existing.get(id).isOpen)))
      .map(id => existing.get(id) ?? TaskGroup.fromRecord(this.childLine(id), id, records));
    return detached;
  }

  updatedOccurrence(task, records, { moved, sync }) {
    const group = this.copy(task.line);

    if (moved && task.isOpen) group.children = group.children.filter(child => child.isOpen);
    const detached = sync && task.isOpen ? group.syncChildren(records) : [];
    const closing = this.isOpen && !task.isOpen;
    const completed = group.children.flatMap(child => child.followParent(task, closing));

    return { group, detached, completed };
  }

  // Only a closed or moved child can finish its parent. Deleting a child leaves it open.
  replaceChild(child, replacements, records) {
    const attached = [], detached = [];

    for (const node of replacements) {
      if (node.isOpen && node.date !== this.date) detached.push(node);
      else attached.push(node);
    }

    this.children.splice(this.children.indexOf(child), 1, ...attached);
    const moved = detached.length > 0;
    const outcome = moved || attached.some(node => !node.isOpen)
      ? this.outcome(records, moved) : null;

    return { outcome, detached };
  }

  outcome(records, moved) {
    if (!this.isOpen || this.children.some(node => node.isOpen)) return null;
    const present = new Set(this.children.map(node => node.id));
    const expected = records[this.id]?.subtasks ?? [];
    const missing = expected.some(id => !records[id]?.archived && !present.has(id));

    if (moved || missing || this.children.some(node => !node.isDone)) return { status: "skipped" };
    const date = this.children.map(node => node.doneOn).filter(Boolean).sort().at(-1);

    return { status: "done", date };
  }
}

export const withSubtasks = (line, id, records) => TaskGroup.fromRecord(line, id, records).toRows();
