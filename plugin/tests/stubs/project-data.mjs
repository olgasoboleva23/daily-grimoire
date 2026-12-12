import { RecordModel } from "#/shared/lib/recordModel.js";
import { JournalEntry } from "#/pages/projects/model/journalEntry.js";
// Replace project fixtures in a single database snapshot.
import { projects, project_stages, project_links, project_stage_tasks, notes } from "#/shared/db/tables.js";
import { ProjectOperations } from "#/entities/project/operation/project.js";
import { Project } from "#/entities/project/model/project.js";

export const allProjects = async () => Object.fromEntries((await ProjectOperations.index()).map(row => [row.id, row]));

export const seedProjects = records => Project.transaction(() => {
  RecordModel.delete(projects).run();
  for (const [position, [key, record]] of Object.entries(records).entries()) {
    const id = Number(key);
    const { stages = [], links = [], showInCalendar, ...fields } = record;
    RecordModel.insert(projects).values({ id, position, ...fields,
      is_shown_in_calendar: showInCalendar ?? null }).run();
    links.forEach((link, position) =>
      RecordModel.insert(project_links).values({ ...link, project_id: id, position }).run());
    stages.forEach((stage, position) => {
      RecordModel.insert(project_stages).values({ id: stage.id, name: stage.name, project_id: id, position }).run();
      (stage.tasks ?? []).forEach((task_id, position) =>
        RecordModel.insert(project_stage_tasks).values({ stage_id: stage.id, position, task_id }).run());
    });
  }
  return true;
});

export const seedProjectNotes = records => JournalEntry.transaction(() => {
  RecordModel.delete(notes).run();
  for (const [id, { owner, target, ...fields }] of Object.entries(records))
    RecordModel.insert(notes).values({ ...fields, id: Number(id), owner_id: owner?.id,
      owner_kind: owner?.kind, target_id: target.id, target_kind: target.kind }).run();
  return true;
});
