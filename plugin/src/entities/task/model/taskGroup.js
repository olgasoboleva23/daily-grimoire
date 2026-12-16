// Link a calendar family by occurrence ID. New children receive IDs when their parent is saved.
export class TaskGroup {
  constructor(row, children = []) {
    this.row = row;
    this.children = children;
  }

  get taskId() { return this.row.task_id; }
  get date() { return this.row.date; }
  get doneOn() { return this.row.completed_on; }
  get isDone() { return !!this.doneOn; }
  get isOpen() { return !this.doneOn && !this.row.skipped_on; }

  static at(rows, index) {
    const nodes = new Map(rows.map(row => [row.id, new TaskGroup(row)]));

    for (const node of nodes.values()) nodes.get(node.row.parent)?.children.push(node);

    const selected = nodes.get(rows[index].id);
    const parents = [];
    let parent = nodes.get(selected.row.parent);

    while (parent) {
      parents.push(parent);
      parent = nodes.get(parent.row.parent);
    }

    return { selected, parents };
  }

  static fromRecord(dates, taskId, records, ancestors = new Set()) {
    const group = new TaskGroup({ ...dates, task_id: taskId });
    const path = new Set([...ancestors, taskId]);

    for (const id of records[taskId]?.subtasks ?? []) {
      if (records[id] && !records[id].archived && !path.has(id))
        group.children.push(TaskGroup.fromRecord(dates, id, records, path));
    }

    return group;
  }

  flatten(parent = null) {
    if (this.isOpen && !this.date) return this.children.flatMap(child => child.flatten());
    return [{ row: this.row, parent }, ...this.children.flatMap(child => child.flatten(this.row))];
  }

  copy(dates = {}) {
    return new TaskGroup({ ...this.row, ...dates }, this.children.map(child => child.copy()));
  }

  history() { return this.isOpen ? this.children.flatMap(child => child.history()) : [this]; }

  followParent(parent, close) {
    if (!this.isOpen) return [];
    if (close) {
      this.row.completed_on = parent.doneOn;
      this.row.skipped_on = parent.row.skipped_on;
    } else if (this.date !== parent.date) {
      this.row.date = parent.date;
      this.row.day_position = null;
    }

    const completed = this.children.flatMap(child => child.followParent(parent, close));

    return close && parent.isDone ? [this.taskId, ...completed] : completed;
  }

  syncChildren(records) {
    const ids = records[this.taskId]?.subtasks ?? [];
    const existing = new Map(this.children.map(child => [child.taskId, child]));
    const detached = [...existing.values()].filter(child => !ids.includes(child.taskId))
      .flatMap(child => child.history());
    this.children = ids.filter(id => records[id] && (!records[id].archived ||
      (existing.has(id) && !existing.get(id).isOpen)))
      .map(id => existing.get(id) ?? TaskGroup.fromRecord({ date: this.date }, id, records));
    return detached;
  }

  updatedOccurrence(dates, records, { moved, sync }) {
    const group = this.copy(dates);

    if (this.date !== group.date) group.row.day_position = null;
    if (moved && group.isOpen) group.children = group.children.filter(child => child.isOpen);
    const detached = sync && group.isOpen ? group.syncChildren(records) : [];
    const closing = this.isOpen && !group.isOpen;
    const completed = group.children.flatMap(child => child.followParent(group, closing));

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
    const present = new Set(this.children.map(node => node.taskId));
    const expected = records[this.taskId]?.subtasks ?? [];
    const missing = expected.some(id => !records[id]?.archived && !present.has(id));

    if (moved || missing || this.children.some(node => !node.isDone)) return { status: "skipped" };
    const date = this.children.map(node => node.doneOn).filter(Boolean).sort().at(-1);

    return { status: "done", date };
  }
}
