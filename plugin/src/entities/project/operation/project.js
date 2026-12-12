// Apply project, stage and link changes to current records and manage project covers.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { app as vaultApp } from "#/shared/host/index.js";
import { importCover } from "#/shared/vault/index.js";
import * as contract from "../contract/project.js";
import { Project } from "../model/project.js";
import { and, eq } from "drizzle-orm";
import { nextPosition } from "#/shared/db/query.js";
import { ok } from "#/shared/lib/check.js";
import { projects, project_links as links, project_stages as stages,
  project_stage_tasks as members } from "#/shared/db/tables.js";
import { Stage } from "../model/stage.js";

class ProjectOperations extends RecordOperations {
  constructor() {
    super(Project, record => new Project(record).editableFields);
  }

  missingRecordMessage = "project changed or was deleted; open it again";
  changedRecordMessage = this.missingRecordMessage;
  changedProject = () => this.say(this.changedRecordMessage);

  projectFields({ id, position, is_shown_in_calendar, ...fields }) {
    const record = Object.fromEntries(Object.entries(fields)
      .filter(([field, value]) => field === "cover" || value !== null));

    if (is_shown_in_calendar !== null) record.showInCalendar = is_shown_in_calendar;
    return record;
  }

  projectRecords(orm, id) {
    const byProject = column => id === undefined ? undefined : eq(column, id);
    const rows = id === undefined ? Project.readAll(orm) : [Project.find(id, orm)].filter(Boolean);

    if (!rows.length) return [];
    const records = new Map(rows.map(row =>
      [row.id, { id: row.id, ...this.projectFields(row), stages: [] }]));

    for (const { id: linkId, project_id, title, url } of orm.select().from(links)
      .where(byProject(links.project_id)).orderBy(links.project_id, links.position).all())
      (records.get(project_id).links ??= []).push({ id: linkId, title, url });

    const stageTasks = orm.select({
      stageId: stages.id, projectId: stages.project_id, name: stages.name,
      taskId: members.task_id,
    }).from(stages).leftJoin(members, eq(members.stage_id, stages.id))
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

  readProjectFields = (id, transaction) => Project.read(orm => {
    const row = Project.find(id, orm);

    return row && { id, ...this.projectFields(row) };
  }, transaction);

  readProjects = transaction => Project.read(orm => this.projectRecords(orm), transaction);

  readProject = (id, transaction) =>
    Project.read(orm => this.projectRecords(orm, id)[0] ?? null, transaction);

  readStage = (project, expected, transaction) =>
    Stage.read(orm => {
      const stage = orm.select({ id: stages.id, name: stages.name }).from(stages)
        .where(Stage.matches(project, expected)).get();

      if (!stage) return null;
      const tasks = orm.select({ task: members.task_id }).from(members)
        .where(eq(members.stage_id, stage.id)).orderBy(members.position).all();

      return { ...stage, tasks: tasks.map(row => row.task) };
    }, transaction);

  isProjectTask = (id, orm) => !!orm.select({ stage: members.stage_id }).from(members)
    .where(eq(members.task_id, id)).limit(1).get();

  createProject = async values => this.apply(contract.project(values),
    value => this.addRecord(value));

  addRecord(values) {
    return Project.transaction(transaction => transaction.insert(projects)
      .values({ ...values, result: "", notes: "", position: nextPosition(transaction, projects) })
      .returning({ id: projects.id }).get().id);
  }

  newProject = async ({ cover: file, ...values }, upload = importCover) =>
    this.apply(contract.project(values), async value => {
      const cover = file ? await upload(vaultApp, file) : null;

      if (file && !cover) return null;
      return this.addRecord({ ...value, cover });
    }, null);

  saveProject = (id, patch, before) => this.apply(contract.patch(patch), value =>
    Project.transaction(transaction => {
      const current = this.readProjectFields(id, transaction);
      const check = this.checkRecord(current, ok, before ? { before } : {});

      if (!check.valid) return this.say(check.problem);
      const { showInCalendar, ...fields } = value;

      if (showInCalendar !== undefined) fields.is_shown_in_calendar = showInCalendar;
      if (Object.keys(fields).length)
        transaction.update(projects).set(fields).where(eq(projects.id, id)).run();
      return true;
    }));

  editProject = (id, { name, description, cover: file, showInCalendar }, before,
    upload = importCover) => this.apply(contract.project({ name, description }), async fields => {
      const check = this.checkRecord(await this.readProjectFields(id), ok, { before });

      if (!check.valid) return this.say(check.problem);
      const patch = { name: fields.name, description: fields.description,
        showInCalendar: showInCalendar !== false };

      if (file) {
        patch.cover = await upload(vaultApp, file);
        if (!patch.cover) return false;
      }

      return this.saveProject(id, patch, before);
    });

  renameStage = (project, stage, next) => {
    const checked = contract.stageName(next);

    if (!checked.valid || checked.value === stage.name) return false;
    return Stage.transaction(transaction => !!transaction.update(stages)
      .set({ name: checked.value })
      .where(Stage.matches(project, stage)).returning({ id: stages.id }).get()
      || this.say("project changed, try again"));
  };

  append(project, table, values) {
    return Project.transaction(transaction => {
      if (!transaction.select({ id: projects.id }).from(projects)
        .where(eq(projects.id, project)).get())
        return false;
      transaction.insert(table).values({ ...values, project_id: project,
        position: nextPosition(transaction, table, eq(table.project_id, project)) }).run();
      return true;
    });
  }

  addLink = (project, input) => this.apply(contract.link(input), async ({ title, url }) =>
    await this.append(project, links, { title: title || url, url }) || this.changedProject());

  removeLink = (project, link) => Project.transaction(transaction => !!transaction.delete(links)
    .where(and(eq(links.id, link.id), eq(links.project_id, project), eq(links.url, link.url)))
    .returning({ id: links.id }).get());

  addStage = (project, input) => this.apply(contract.stageName(input),
    name => this.append(project, stages, { name }));

  insertMembership(transaction, stage, task, id = undefined) {
    const owner = eq(members.stage_id, stage);
    const link = and(owner, eq(members.task_id, task));

    if (transaction.select({ id: members.id }).from(members).where(link).limit(1).get())
      return null;
    return transaction.insert(members).values({ id, stage_id: stage, task_id: task,
      position: nextPosition(transaction, members, owner) }).returning({ id: members.id }).get();
  }

  addTaskToStage = async (project, stage, task, onLinked) => {
    if (!Number.isSafeInteger(task) || task < 1) return false;
    const saved = await Stage.transaction(transaction => {
      if (!transaction.select({ id: stages.id }).from(stages)
        .where(Stage.matches(project, stage)).get())
        return false;
      return { added: this.insertMembership(transaction, stage.id, task) };
    });

    if (!saved) return this.say("project changed, try again");
    if (saved.added && onLinked) {
      const id = saved.added.id;

      onLinked(present => Stage.transaction(transaction => {
        if (present) return !!Stage.find(stage.id, transaction)
          && !!this.insertMembership(transaction, stage.id, task, id);
        return !!transaction.delete(members).where(and(eq(members.id, id),
          eq(members.stage_id, stage.id), eq(members.task_id, task)))
          .returning({ id: members.id }).get();
      }));
    }

    return true;
  };

  removeProjectRecord = (transaction, id, before) => {
    if (!before || !RecordOperations.matches(this.readProject(id, transaction), before)) {
      this.changedProject();
      return null;
    }

    transaction.delete(projects).where(eq(projects.id, id)).run();
    const shared = before.cover && transaction.select({ id: projects.id }).from(projects)
      .where(eq(projects.cover, before.cover)).limit(1).get();

    return { unusedCover: shared ? null : before.cover };
  };

  removeStageRecord = (transaction, project, before, deleteTasks) => {
    const stage = before && this.readStage(project, before, transaction);

    if (!stage || !RecordOperations.matches(stage.tasks, before.tasks)) {
      this.changedProject();
      return null;
    }

    transaction.delete(stages).where(eq(stages.id, stage.id)).run();
    return new Set(deleteTasks ? stage.tasks : []);
  };

  trashProjectCover = async (path, trash = file => vaultApp.fileManager.trashFile(file)) => {
    const file = path && vaultApp.vault.getFileByPath(path);

    if (file) await trash(file);
  };
}

export const {
  readProjectFields, readProjects, readProject, readStage, isProjectTask, changedProject,
  createProject, newProject, saveProject, editProject, renameStage, addLink, removeLink,
  addStage, addTaskToStage, removeProjectRecord, removeStageRecord, trashProjectCover,
} = new ProjectOperations();
