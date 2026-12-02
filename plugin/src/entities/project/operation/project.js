// Apply project, stage and link changes to current records and manage project covers.
import { fail } from "#/shared/lib/check.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { nextId } from "#/shared/lib/ids.js";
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
    return this.repository.add({ ...values, result: "", notes: "", stages: [] }, "p");
  }

  newProject = async ({ cover: file, ...values }, upload = importCover) =>
    this.apply(contract.project(values), async value => {
      const cover = file ? await upload(vaultApp, file) : null;

      if (file && !cover) return null;
      return this.addRecord({ ...value, cover });
    }, null);

  saveProject = (key, patch) => this.change(key, () => contract.patch(patch),
    (record, value) => ({ ...record, ...value }));

  editProject = async (key, { name, description, cover: file, showInCalendar }, before,
    upload = importCover) => this.apply(contract.project({ name, description }), fields => {
      const patch = { name: fields.name, description: fields.description,
        showInCalendar: showInCalendar !== false };
      const prepare = file ? async () => await upload(vaultApp, file) || false : undefined;

      return this.change(key, () => contract.patch(patch),
        (record, value, cover) => ({ ...record, ...value, cover: cover ?? record.cover ?? null }),
        { before, prepare });
    });

  renameStage = (key, index, name, next) => {
    const checked = contract.stageName(next);

    if (!checked.valid || checked.value === name) return false;
    const check = p => p.stages?.[index]?.name === name
      ? checked : fail("project changed, try again");

    return this.change(key, check, (p, value) => ({
      ...p, stages: p.stages.map((s, i) => i === index ? { ...s, name: value } : s),
    }));
  };

  addLink = (key, input) => this.change(key, () => contract.link(input), (p, { title, url }) => ({
    ...p, links: [...p.links ?? [], { title: title || url, url }],
  }));

  removeLink = (key, index, url) => this.repository.update(key, p =>
    p.links?.[index]?.url === url ? { ...p, links: p.links.filter((_, i) => i !== index) } : null);

  addStage = (key, input) => this.apply(contract.stageName(input), name =>
    this.repository.edit(all => {
      const p = all[key];

      if (!p) return null;
      const ids = Object.values(all).flatMap(project => (project.stages ?? []).map(s => s.id));
      const id = nextId("st", ids);

      p.stages = [...p.stages ?? [], { id, name, tasks: [] }];
      return all;
    }));

  addTaskToStage = async (key, index, stageName, id, onLinked) => {
    if (!id) return false;
    let linkedStage;
    const saved = await this.repository.update(key, p => {
      const stage = p.stages?.[index];

      if (!stage || stage.name !== stageName) {
        this.say("project changed, try again");
        return null;
      }

      if (stage.tasks.includes(id)) return p;
      linkedStage = stage;
      return {
        ...p,
        stages: p.stages.map((st, i) => i === index ? { ...st, tasks: [...st.tasks, id] } : st),
      };
    });

    if (saved && linkedStage && onLinked) {
      // Identify this exact stage; an existing link never belongs to this creation's Undo.
      const setLink = present => this.repository.update(key, p => {
        const at = linkedStage.id ? p.stages?.findIndex(s => s.id === linkedStage.id) : index;
        const stage = p.stages?.[at];

        if (!stage || (!linkedStage.id && stage.name !== stageName)) return null;
        if (stage.tasks.includes(id) === present) return null;
        const tasks = present ? [...stage.tasks, id] : stage.tasks.filter(t => t !== id);

        return { ...p, stages: p.stages.map((st, i) => i === at ? { ...st, tasks } : st) };
      });
      onLinked(setLink);
    }

    return saved;
  };

  removeProjectRecord = async (key, before) => {
    if (!before) return null;
    let shared = false;
    const saved = await this.repository.edit(all => {
      if (!RecordOperations.matches(all[key], before)) return null;
      delete all[key];
      shared = Object.values(all).some(p => p?.cover === before.cover);
      return all;
    });

    if (!saved) {
      this.changedProject();
      return null;
    }

    return { unusedCover: shared ? null : before.cover };
  };

  // Check the confirmed stage and find tasks that no remaining stage uses in the same write.
  removeStageRecord = async (key, index, before, deleteTasks) => {
    if (!before) return null;
    const exclusive = new Set(deleteTasks ? before.tasks : []);
    const saved = await this.repository.edit(all => {
      const stages = all[key]?.stages;
      const stage = stages?.[index];

      if (!stage || stage.id !== before.id || stage.name !== before.name
        || !RecordOperations.matches(stage.tasks, before.tasks)) {
        this.changedProject();
        return null;
      }

      stages.splice(index, 1);
      if (exclusive.size) for (const p of Object.values(all))
        for (const other of p.stages ?? []) for (const id of other.tasks) exclusive.delete(id);
      return all;
    });

    return saved ? exclusive : null;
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
