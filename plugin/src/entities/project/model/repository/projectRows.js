// Read ordered projects, links, stages and task memberships from the same SQLite snapshot.
import { eq, sql } from "drizzle-orm";
import { projects, project_links as links, project_stages as stages,
  project_stage_tasks as tasks } from "#/shared/db/tables.js";

export function readProjects(orm, id) {
  const byProject = column => id === undefined ? undefined : eq(column, id);
  const records = new Map();

  for (const { id: key, show_in_calendar, ...fields } of orm.select().from(projects)
    .where(byProject(projects.id)).orderBy(sql`rowid`).all()) {
    const record = Object.fromEntries(Object.entries(fields)
      .filter(([field, value]) => field === "cover" || value !== null));

    if (show_in_calendar !== null) record.showInCalendar = Boolean(show_in_calendar);
    records.set(key, { ...record, stages: [] });
  }

  for (const { project_id, title, url } of orm.select().from(links)
    .where(byProject(links.project_id)).orderBy(links.project_id, links.position).all()) {
    (records.get(project_id).links ??= []).push({ title, url });
  }

  let current;

  for (const { stageId, projectId, name, taskId } of orm.select({
    stageId: stages.id, projectId: stages.project_id, name: stages.name, taskId: tasks.task_id,
  }).from(stages).leftJoin(tasks, eq(tasks.stage_id, stages.id)).where(byProject(stages.project_id))
    .orderBy(stages.project_id, stages.position, tasks.position).all()) {
    if (current?.id !== stageId) {
      current = { id: stageId, name, tasks: [] };
      records.get(projectId).stages.push(current);
    }

    if (taskId !== null) current.tasks.push(taskId);
  }

  return Object.fromEntries(records);
}

export function saveProjectRecord(orm, id, record, before) {
  const { name, status = null, description = null, cover = null, result = null, notes = null,
    showInCalendar, stages: ordered = [], links: urls = [] } = record;
  const fields = { name, status, description, cover, result, notes,
    show_in_calendar: showInCalendar == null ? null : Number(showInCalendar) };

  orm.insert(projects).values({ id, ...fields })
    .onConflictDoUpdate({ target: projects.id, set: fields }).run();

  if (!before || JSON.stringify(before.links ?? []) !== JSON.stringify(urls)) {
    orm.delete(links).where(eq(links.project_id, id)).run();
    for (const [position, { title, url }] of urls.entries())
      orm.insert(links).values({ project_id: id, position, title, url }).run();
  }

  if (!before || JSON.stringify(before.stages ?? []) !== JSON.stringify(ordered)) {
    orm.delete(stages).where(eq(stages.project_id, id)).run();
    for (const [position, stage] of ordered.entries()) {
      orm.insert(stages).values({ id: stage.id, project_id: id, position, name: stage.name }).run();
      for (const [index, task_id] of (stage.tasks ?? []).entries())
        orm.insert(tasks).values({ stage_id: stage.id, position: index, task_id }).run();
    }
  }
}
