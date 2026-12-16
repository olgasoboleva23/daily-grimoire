import { ProjectLink } from "#/entities/project/model/projectLink.js";
import { Stage } from "#/entities/project/model/stage.js";
import { ProjectStageTask } from "#/entities/project/model/projectStageTask.js";
import { Note } from "#/entities/note/index.js";
// Replace project fixtures in a single database snapshot.
import { ne } from "drizzle-orm";
import { notes, projects } from "#/shared/db/tables.js";
import { ProjectOperations } from "#/entities/project/operation/project.js";
import { Project } from "#/entities/project/model/project.js";

export const allProjects = async () => Object.fromEntries((await ProjectOperations.index()).map(row => [row.id, row]));

export const seedProjects = records => Project.transaction(() => {
  Project.delete().run();
  for (const [position, [key, record]] of Object.entries(records).entries()) {
    const id = Number(key);
    const { stages = [], links = [], showInCalendar, ...fields } = record;
    Project.insert().values({ id, position, ...fields,
      is_shown_in_calendar: showInCalendar ?? null }).run();
    links.forEach((link, position) =>
      ProjectLink.insert().values({ ...link, project_id: id, position }).run());
    stages.forEach((stage, position) => {
      Stage.insert().values({ id: stage.id, name: stage.name, project_id: id, position }).run();
      (stage.tasks ?? []).forEach((task_id, position) =>
        ProjectStageTask.insert().values({ stage_id: stage.id, position, task_id }).run());
    });
  }
  return true;
});

export const seedProjectNotes = records => Note.transaction(() => {
  Note.delete().where(ne(notes.target_kind, "course")).run();
  for (const [id, { owner, target, ...fields }] of Object.entries(records))
    Note.insert().values({ ...fields, id: Number(id), owner_id: owner?.id,
      owner_kind: owner?.kind, target_id: target.id, target_kind: target.kind }).run();
  return true;
});
