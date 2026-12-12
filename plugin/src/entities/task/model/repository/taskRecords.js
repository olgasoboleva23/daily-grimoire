const fields = [
  "name", "area", "difficulty", "daytime", "sticker", "goal",
  "position", "pool", "current_variant", "after_id",
];

export function archivedOccurrences({ select }) {
  const rows = select("task_occurrences", {
    where: { is_archived: 1 }, orderBy: ["position", "id"],
  });
  const children = new Map();
  const families = new Map();

  for (const row of rows) {
    if (!children.has(row.parent)) children.set(row.parent, []);
    children.get(row.parent).push(row);
  }

  const family = root => [root, ...(children.get(root.id) ?? []).flatMap(family)];

  for (const root of children.get(null) ?? []) {
    if (!families.has(root.task_id)) families.set(root.task_id, []);
    families.get(root.task_id).push(family(root));
  }

  return families;
}

export function readTaskRecords({ select }, id) {
  const where = id === undefined ? undefined : { id };
  const results = new Map();

  for (const row of select("tasks", { where, orderBy: ["rowid"] })) {
    const record = {};

    for (const field of fields) {
      const value = row[field];

      if (value !== null) record[field] = field === "pool" ? Boolean(value) : value;
    }

    const variants = JSON.parse(row.variants);

    if (row.composition_mode === "steps") record.composition_mode = "steps";
    if (variants.length) record.variants = variants;
    if (row.is_archived) record.archived = [];

    results.set(row.id, record);
  }

  const listWhere = id === undefined ? undefined : { task_id: id };

  for (const row of select("task_subtasks", { where: listWhere, orderBy: ["task_id", "position"] }))
    (results.get(row.task_id).subtasks ??= []).push(row.child_id);

  if ([...results.values()].some(record => record.composition_mode === "steps")) {
    const steps = select("task_steps", { where: listWhere, orderBy: ["task_id", "position"] });

    for (const { task_id, name, sticker } of steps)
      (results.get(task_id).steps ??= []).push({ name, ...(sticker !== null && { sticker }) });
  }

  if ([...results.values()].some(record => record.archived)) {
    for (const [taskId, copies] of archivedOccurrences({ select })) {
      const record = results.get(taskId);

      if (record?.archived)
        record.archived = copies.map(rows => rows.map(row => row.raw).join("\n"));
    }
  }

  return Object.fromEntries(results);
}

export function writeTaskRecord({ upsert, insert, deleteWhere }, id, record, before) {
  if (record == null) return deleteWhere("tasks", { id });
  const row = { id };

  for (const field of fields) row[field] = record[field] ?? null;

  row.composition_mode = record.composition_mode ?? "subtasks";
  row.variants = JSON.stringify(record.variants ?? []);
  row.is_archived = Number(Array.isArray(record.archived));

  const subtasks = record.subtasks ?? [], steps = record.steps ?? [];
  const subtasksChanged = JSON.stringify(before?.subtasks ?? []) !== JSON.stringify(subtasks);
  const stepsChanged = JSON.stringify(before?.steps ?? []) !== JSON.stringify(steps);

  if (subtasksChanged && before?.subtasks?.length) deleteWhere("task_subtasks", { task_id: id });
  if (stepsChanged && before?.steps?.length) deleteWhere("task_steps", { task_id: id });
  upsert("tasks", row, ["id"]);

  if (subtasksChanged) {
    for (const [position, child_id] of subtasks.entries())
      insert("task_subtasks", { task_id: id, position, child_id });
  }

  if (stepsChanged) {
    for (const [position, { name, sticker }] of steps.entries())
      insert("task_steps", { task_id: id, position, name, sticker: sticker ?? null });
  }

  return true;
}
