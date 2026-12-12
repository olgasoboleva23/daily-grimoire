// Projects and Calendar display ordered stages, tasks and links from one database snapshot.
import { eq } from "drizzle-orm";
import { projects, project_links as links, project_stages as stages,
  project_stage_tasks as memberships } from "#/shared/db/tables.js";

export function projectFields({ id, position, is_shown_in_calendar, ...fields }) {
  const record = Object.fromEntries(Object.entries(fields)
    .filter(([field, value]) => field === "cover" || value !== null));

  if (is_shown_in_calendar !== null) record.showInCalendar = Boolean(is_shown_in_calendar);
  return record;
}

export function readProjects(orm, id) {
  const byProject = column => id === undefined ? undefined : eq(column, id);
  const rows = orm.select().from(projects).where(byProject(projects.id))
    .orderBy(projects.position, projects.id).all();
  const records = new Map(rows.map(row => [row.id, { ...projectFields(row), stages: [] }]));

  for (const { project_id, title, url } of orm.select().from(links)
    .where(byProject(links.project_id)).orderBy(links.project_id, links.position).all())
    (records.get(project_id).links ??= []).push({ title, url });

  const stageTasks = orm.select({
    stageId: stages.id, projectId: stages.project_id, name: stages.name,
    taskId: memberships.task_id,
  }).from(stages).leftJoin(memberships, eq(memberships.stage_id, stages.id))
    .where(byProject(stages.project_id))
    .orderBy(stages.project_id, stages.position, memberships.position).all();
  let stage;

  for (const { stageId, projectId, name, taskId } of stageTasks) {
    if (stage?.id !== stageId) {
      stage = { id: stageId, name, tasks: [] };
      records.get(projectId).stages.push(stage);
    }

    if (taskId !== null) stage.tasks.push(taskId);
  }

  return records;
}
