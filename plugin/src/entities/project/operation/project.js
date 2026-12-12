// Apply project, stage and link changes to current records and manage project covers.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { app as vaultApp } from "#/shared/host/index.js";
import { importCover } from "#/shared/vault/index.js";
import * as contract from "../contract/project.js";
import { Project } from "../model/project.js";
import { projects } from "../model/repository/projects.js";

const changed = "project changed or was deleted; open it again";

const editorFields = record => new Project(record).editableFields;

class ProjectOperations extends RecordOperations {
  missingRecordMessage = changed;
  changedRecordMessage = changed;
  changedProject = () => this.say(changed);

  createProject = async values => this.apply(contract.project(values),
    value => this.addRecord(value));

  addRecord(values) {
    return this.repository.add({ ...values, result: "", notes: "" });
  }

  newProject = async ({ cover: file, ...values }, upload = importCover) =>
    this.apply(contract.project(values), async value => {
      const cover = file ? await upload(vaultApp, file) : null;

      if (file && !cover) return null;
      return this.addRecord({ ...value, cover });
    }, null);

  saveProject = (key, patch) => this.change(key, () => contract.patch(patch),
    (_record, value) => value);

  editProject = async (key, { name, description, cover: file, showInCalendar }, before,
    upload = importCover) => this.apply(contract.project({ name, description }), fields => {
      const patch = { name: fields.name, description: fields.description,
        showInCalendar: showInCalendar !== false };
      const prepare = file ? async () => await upload(vaultApp, file) || false : undefined;

      return this.change(key, () => contract.patch(patch),
        (_record, value, cover) => ({ ...value, ...(cover && { cover }) }),
        { before, prepare });
    });

  renameStage = async (key, index, expected, next) => {
    const checked = contract.stageName(next);

    if (!checked.valid || checked.value === expected.name) return false;
    return await this.repository.renameStage(key, index, expected, checked.value)
      || this.say("project changed, try again");
  };

  addLink = (key, input) => this.apply(contract.link(input), async ({ title, url }) =>
    await this.repository.addLink(key, title || url, url) || this.changedProject());

  removeLink = (key, index, url) => this.repository.removeLink(key, index, url);

  addStage = (key, input) => this.apply(contract.stageName(input), name =>
    this.repository.addStage(key, name));

  addTaskToStage = async (key, index, expected, task, onLinked) => {
    if (!Number.isSafeInteger(task) || task < 1) return false;
    const saved = await this.repository.addTask(key, index, expected, task);

    if (!saved) return this.say("project changed, try again");
    if (saved.added && onLinked)
      onLinked(present => this.repository.setTask(expected.id, task, present));
    return true;
  };

  removeProjectRecord = (orm, key, before) => {
    const result = this.repository.removeConfirmed(orm, key, before, RecordOperations.matches);

    if (!result) this.changedProject();
    return result;
  };

  removeStageRecord = (orm, key, index, before, deleteTasks) => {
    const stage = before && this.repository.stageWithTasks(orm, key, index, before);

    if (!stage || !RecordOperations.matches(stage.tasks, before.tasks)) {
      this.changedProject();
      return null;
    }

    this.repository.deleteStage(orm, stage.id);
    return new Set(deleteTasks ? stage.tasks : []);
  };
}

export const {
  changedProject, createProject, newProject, saveProject, editProject, renameStage, addLink,
  removeLink,
  addStage, addTaskToStage, removeProjectRecord, removeStageRecord,
} = new ProjectOperations(projects, editorFields);

const trashCoverFile = file => vaultApp.fileManager.trashFile(file);

export async function trashProjectCover(path, trash = trashCoverFile) {
  const file = path && vaultApp.vault.getFileByPath(path);

  if (file) await trash(file);
}
