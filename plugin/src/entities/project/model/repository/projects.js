import { and, eq } from "drizzle-orm";
import { nextPosition } from "#/shared/db/query.js";
import { Collection } from "#/shared/db/collection.js";
import { projects as table, project_links as links, project_stages as stages,
  project_stage_tasks as memberships } from "#/shared/db/tables.js";
import { readProjects, projectFields } from "./projectRows.js";

const write = change => Collection.write("projects", ({ orm }) => change(orm));

class ProjectRepository {
  fields(orm, id) {
    const row = orm.select().from(table).where(eq(table.id, id)).get();

    return row && projectFields(row);
  }

  get = id => Collection.read(({ orm }) => this.fields(orm, id) ?? null);

  watch(onChange) {
    return Collection.watch({ scope: "projects", onChange: ({ orm }) => onChange(readProjects(orm)),
      onClose: () => onChange(null) });
  }

  add = fields => write(orm => {
    const position = nextPosition(orm, table);

    return orm.insert(table).values({ ...fields, position }).returning({ id: table.id }).get().id;
  });

  update = (id, change) => write(orm => {
    const record = this.fields(orm, id);
    const patch = record && change(record);

    if (!patch) return false;
    const { showInCalendar, ...fields } = patch;

    if (showInCalendar !== undefined) fields.is_shown_in_calendar = Number(showInCalendar);
    if (Object.keys(fields).length) orm.update(table).set(fields).where(eq(table.id, id)).run();
    return true;
  });

  removeConfirmed(orm, id, before, matches) {
    if (!before || !matches(readProjects(orm, id).get(id), before)) return null;
    orm.delete(table).where(eq(table.id, id)).run();
    const shared = before.cover && orm.select({ id: table.id }).from(table)
      .where(eq(table.cover, before.cover)).limit(1).get();

    return { unusedCover: shared ? null : before.cover };
  }

  // Deletion leaves gaps in positions. The screen supplies a visible index and its original stage.
  stageAt(orm, project, index, expected) {
    if (!Number.isInteger(index) || index < 0) return null;
    const row = orm.select({ id: stages.id, name: stages.name }).from(stages)
      .where(eq(stages.project_id, project)).orderBy(stages.position).limit(1).offset(index).get();

    return row && row.id === expected.id && row.name === expected.name ? row : null;
  }

  stageWithTasks(orm, project, index, expected) {
    const stage = this.stageAt(orm, project, index, expected);

    if (!stage) return null;
    const rows = orm.select({ task: memberships.task_id }).from(memberships)
      .where(eq(memberships.stage_id, stage.id)).orderBy(memberships.position).all();

    return { ...stage, tasks: rows.map(row => row.task) };
  }

  readStage = (project, index, expected) =>
    Collection.read(({ orm }) => this.stageWithTasks(orm, project, index, expected));

  appendToProject(project, rows, values) {
    return write(orm => {
      const position = nextPosition(orm, rows, eq(rows.project_id, project));

      try {
        orm.insert(rows).values({ ...values, project_id: project, position }).run();
        return true;
      } catch (error) {
        const cause = error.cause ?? error;

        if (cause.code === "SQLITE_CONSTRAINT_FOREIGNKEY" ||
          cause.message === "FOREIGN KEY constraint failed") return false;
        throw error;
      }
    });
  }

  addStage = (project, name) => this.appendToProject(project, stages, { name });

  renameStage = (project, index, expected, name) => write(orm => {
    const stage = this.stageAt(orm, project, index, expected);

    if (!stage) return false;
    orm.update(stages).set({ name }).where(eq(stages.id, stage.id)).run();
    return true;
  });

  deleteStage(orm, id) { orm.delete(stages).where(eq(stages.id, id)).run(); }

  addLink = (project, title, url) => this.appendToProject(project, links, { title, url });

  removeLink = (project, index, url) => write(orm => {
    if (!Number.isInteger(index) || index < 0) return false;
    const owner = eq(links.project_id, project);
    const row = orm.select({ position: links.position, url: links.url }).from(links).where(owner)
      .orderBy(links.position).limit(1).offset(index).get();

    if (!row || row.url !== url) return false;
    orm.delete(links).where(and(owner, eq(links.position, row.position))).run();
    return true;
  });

  setMembership(orm, stage, task, present) {
    const owner = eq(memberships.stage_id, stage);
    const link = and(owner, eq(memberships.task_id, task));
    const existing = orm.select({ position: memberships.position }).from(memberships)
      .where(link).limit(1).get();

    if (Boolean(existing) === present) return false;
    if (present) {
      const position = nextPosition(orm, memberships, owner);
      orm.insert(memberships).values({ stage_id: stage, task_id: task, position }).run();
    } else orm.delete(memberships).where(link).run();
    return true;
  }

  addTask = (project, index, expected, task) => write(orm => {
    const stage = this.stageAt(orm, project, index, expected);

    if (!stage) return false;
    return { added: this.setMembership(orm, stage.id, task, true) };
  });

  // Undo follows the saved stage ID even if its name or position has since changed.
  setTask = (stage, task, present) => write(orm => {
    if (!orm.select({ id: stages.id }).from(stages).where(eq(stages.id, stage)).get()) return false;
    return this.setMembership(orm, stage, task, present);
  });
}

export const projects = new ProjectRepository();

export const { readStage } = projects;

export const readProject = id =>
  Collection.read(({ orm }) => readProjects(orm, id).get(id) ?? null);

export function isProjectTask(id, orm) {
  return Boolean(orm.select({ stage: memberships.stage_id }).from(memberships)
    .where(eq(memberships.task_id, id)).limit(1).get());
}
