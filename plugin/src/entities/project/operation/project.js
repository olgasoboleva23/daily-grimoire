// Apply project, stage and link changes to current records and manage project covers.
import { t as tr } from "#/shared/i18n/index.js";
import { ProjectLink } from "../model/projectLink.js";
import { ProjectStageTask } from "../model/projectStageTask.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { app as vaultApp } from "#/shared/host/index.js";
import { importCover } from "#/shared/vault/index.js";
import { ProjectContract } from "../contract/project.js";
import { Project } from "../model/project.js";
import { Note, NoteOperations } from "#/entities/note/@x/project.js";
import { and, eq, getTableColumns } from "drizzle-orm";
import { ok } from "#/shared/lib/check.js";
import {
  isForeignKeyError, nextPosition, notes, projects, project_links as links,
  project_stages as stages, project_stage_tasks as members,
} from "#/shared/db/index.js";
import { Stage } from "../model/stage.js";

export class ProjectOperations extends RecordOperations {
  constructor() {
    super(Project, record => new Project(record).editableFields);
  }

  missingRecordMessage = tr("planning.projects.projectChanged");
  changedRecordMessage = this.missingRecordMessage;
  changedProject = () => this.say(this.changedRecordMessage);

  static #projectFields({ id, position, is_shown_in_calendar, ...fields }) {
    const record = Object.fromEntries(Object.entries(fields)
      .filter(([field, value]) => field === "cover" || value !== null));

    if (is_shown_in_calendar !== null) record.showInCalendar = is_shown_in_calendar;
    return record;
  }

  static #projectRecords(id) {
    const byProject = column => id === undefined ? undefined : eq(column, id);
    const rows = Project.select({
      ...getTableColumns(projects), notes: notes.text, noteId: notes.id,
    })
      .leftJoin(notes, Note.memoFor("project", projects.id))
      .where(byProject(projects.id)).orderBy(projects.position, projects.id).all();

    if (!rows.length) return [];
    const records = new Map(rows.map(row =>
      [row.id, { id: row.id, notes: "", ...ProjectOperations.#projectFields(row), stages: [] }]));

    for (const { id: linkId, project_id, title, url } of ProjectLink.select()
      .where(byProject(links.project_id)).orderBy(links.project_id, links.position).all())
      (records.get(project_id).links ??= []).push({ id: linkId, title, url });

    const stageTasks = Stage.select({
      stageId: stages.id, projectId: stages.project_id, name: stages.name,
      taskId: members.task_id,
    }).leftJoin(members, eq(members.stage_id, stages.id))
      .where(byProject(stages.project_id))
      .orderBy(stages.project_id, stages.position, members.position).all();
    let stage;

    for (const { stageId, projectId, name, taskId } of stageTasks) {
      if (stage?.id !== stageId) {
        stage = { id: stageId, name, tasks: [] };
        records.get(projectId).stages.push(stage);
      }

      if (taskId !== null) stage.tasks.push(taskId);
    }

    return [...records.values()];
  }

  readProjectFields = id => Project.read(() => {
    const row = Project.find(id);

    return row && { id, ...ProjectOperations.#projectFields(row) };
  });

  static index() {
    return Project.read(() => ProjectOperations.#projectRecords());
  }

  readProject = id =>
    Project.read(() => ProjectOperations.#projectRecords(id)[0] ?? null);

  readStage = (project, expected) =>
    Stage.read(() => {
      const stage = Stage.select({ id: stages.id, name: stages.name })
        .where(Stage.matches(project, expected)).get();

      if (!stage) return null;
      const tasks = ProjectStageTask.select({ task: members.task_id })
        .where(eq(members.stage_id, stage.id)).orderBy(members.position).all();

      return { ...stage, tasks: tasks.map(row => row.task) };
    });

  isProjectTask = id => !!ProjectStageTask.select({ stage: members.stage_id })
    .where(eq(members.task_id, id)).limit(1).get();

  createProject = async values => this.apply(ProjectContract.create(values),
    value => this.addRecord(value));

  addRecord(values) {
    return Project.transaction(() => Project.insert()
      .values({ ...values, result: "", position: nextPosition(Project) })
      .returning({ id: projects.id }).get().id);
  }

  newProject = async ({ cover: file, ...values }, upload = importCover) =>
    this.apply(ProjectContract.create(values), async value => {
      const cover = file ? await upload(vaultApp, file) : null;

      if (file && !cover) return null;
      return this.addRecord({ ...value, cover });
    }, null);

  saveProject = (id, patch, before) => this.apply(ProjectContract.update(patch), fields =>
    Project.transaction(() => {
      const current = Project.find(id);
      const check = this.checkRecord(current, ok, before ? { before } : {});

      if (!check.valid) return this.say(check.problem);
      const { notes: text, ...changes } = fields;

      if (text !== undefined && !NoteOperations.saveMemo({
        target: { kind: "project", id }, text, noteId: before ? before.noteId ?? null : undefined,
      })) return this.changedProject();
      return Project.updateChanged(id, changes, current);
    }));

  editProject = (id, { cover: file, ...values }, before, upload = importCover) =>
    this.apply(ProjectContract.editFields(values), async patch => {
      const check = this.checkRecord(await this.readProjectFields(id), ok, { before });

      if (!check.valid) return this.say(check.problem);
      if (file) {
        patch.cover = await upload(vaultApp, file);
        if (!patch.cover) return false;
      }

      return this.saveProject(id, patch, before);
    });

  renameStage = (project, stage, next) => {
    const checked = ProjectContract.stageName(next);

    if (!checked.valid || checked.value === stage.name) return false;
    return Stage.transaction(() => !!Stage.updateTable()
      .set({ name: checked.value })
      .where(Stage.matches(project, stage)).returning({ id: stages.id }).get()
      || this.say(tr("planning.projects.retryProject")));
  };

  append(project, model, values) {
    const { table } = model;

    return Project.transaction(() => {
      if (!Project.select({ id: projects.id })
        .where(eq(projects.id, project)).get())
        return false;
      model.insert().values({ ...values, project_id: project,
        position: nextPosition(model, eq(table.project_id, project)) }).run();
      return true;
    });
  }

  addLink = (project, input) => this.apply(ProjectContract.link(input), async ({ title, url }) =>
    await this.append(project, ProjectLink, { title: title || url, url }) || this.changedProject());

  removeLink = (project, link) => Project.transaction(() => !!ProjectLink.delete()
    .where(and(eq(links.id, link.id), eq(links.project_id, project), eq(links.url, link.url)))
    .returning({ id: links.id }).get());

  addStage = (project, input) => this.apply(ProjectContract.stageName(input),
    name => this.append(project, Stage, { name }));

  static #missingReference(error) {
    if (!isForeignKeyError(error)) throw error;
    return false;
  }

  insertMembership(stage, task, id = undefined) {
    const owner = eq(members.stage_id, stage);

    return ProjectStageTask.insert().values({ id, stage_id: stage, task_id: task,
      position: nextPosition(ProjectStageTask, owner) })
      .onConflictDoNothing({ target: [members.stage_id, members.task_id] })
      .returning({ id: members.id }).get();
  }

  addTaskToStage = async (project, stage, task, onLinked) => {
    if (!Number.isSafeInteger(task) || task < 1) return false;
    const saved = await Stage.transaction(() => {
      if (!Stage.select({ id: stages.id })
        .where(Stage.matches(project, stage)).get())
        return false;
      return { added: this.insertMembership(stage.id, task) };
    }).catch(ProjectOperations.#missingReference);

    if (!saved) return this.say(tr("planning.projects.retryProject"));
    if (saved.added && onLinked) {
      const id = saved.added.id;

      onLinked(present => Stage.transaction(() => {
        if (present) return !!this.insertMembership(stage.id, task, id);
        return !!ProjectStageTask.delete().where(and(eq(members.id, id),
          eq(members.stage_id, stage.id), eq(members.task_id, task)))
          .returning({ id: members.id }).get();
      }).catch(ProjectOperations.#missingReference));
    }

    return true;
  };

  removeProjectRecord = (id, before) => {
    if (!before || !RecordOperations.matches(this.readProject(id), before)) {
      this.changedProject();
      return null;
    }

    Project.delete().where(eq(projects.id, id)).run();
    const shared = before.cover && Project.select({ id: projects.id })
      .where(eq(projects.cover, before.cover)).limit(1).get();

    return { unusedCover: shared ? null : before.cover };
  };

  removeStageRecord = (project, before, deleteTasks) => {
    const stage = before && this.readStage(project, before);

    if (!stage || !RecordOperations.matches(stage.tasks, before.tasks)) {
      this.changedProject();
      return null;
    }

    Stage.delete().where(eq(stages.id, stage.id)).run();
    return new Set(deleteTasks ? stage.tasks : []);
  };

  trashProjectCover = async (path, trash = file => vaultApp.fileManager.trashFile(file)) => {
    const file = path && vaultApp.vault.getFileByPath(path);

    if (file) await trash(file);
  };
}

export const {
  readProjectFields, readProject, readStage, isProjectTask, changedProject,
  createProject, newProject, saveProject, editProject, renameStage, addLink, removeLink,
  addStage, addTaskToStage, removeProjectRecord, removeStageRecord, trashProjectCover,
} = new ProjectOperations();
