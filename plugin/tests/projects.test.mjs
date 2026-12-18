import { activeLines, seedTasks } from "./stubs/task-data.mjs";
import { allProjects, seedProjectNotes } from "./stubs/project-data.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { addNote, JournalOperations, removeNote } from "#/pages/projects/operation/journal.js";
// Project writes with an in-memory vault and made-up projects, tasks and covers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { vault } from "./stubs/vault.mjs";
import { TaskOperations, useTaskStore } from "#/entities/task/index.js";
import {
  createProject, saveProject, addStage, addTaskToStage, newProject, editProject, addLink,
  removeLink, readProject, readStage, renameStage,
} from "#/entities/project/index.js";
import { deleteStage } from "#/pages/projects/scenario/deleteStage.js";
import { deleteProject } from "#/pages/projects/scenario/deleteProject.js";

const taskStore = useTaskStore();

test("createProject: IDs 1 then 2, the full shape, status active by default", async t => {
  await testDatabase(t);
  assert.equal(await createProject({ name: "Garden", description: "beds" }), 1);
  assert.equal(await createProject({ name: "Shed", status: "idea", cover: "a.webp" }), 2);
  assert.deepEqual((await allProjects())[1], {
    id: 1, name: "Garden", status: "active", description: "beds", result: "", notes: "",
    cover: null, stages: [],
  });
  assert.equal((await allProjects())[2].status, "idea");
  assert.equal((await allProjects())[2].cover, "a.webp");
});

test("saveProject merges fields and keeps the rest", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  await saveProject(1, { notes: "x" });
  assert.equal((await allProjects())[1].notes, "x");
  assert.equal((await allProjects())[1].name, "Garden");
});

test("addStage appends", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  await addStage(1, "A");
  await addStage(1, "B");
  assert.deepEqual((await allProjects())[1].stages, [
    { id: 1, name: "A", tasks: [] }, { id: 2, name: "B", tasks: [] },
  ]);
});

test("saveProject and addStage on a missing key write nothing", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  const before = await allProjects();
  await saveProject(9, { notes: "x" });
  assert.equal(await addStage(9, "A"), false);
  assert.deepEqual(await allProjects(), before);
});

test("addTaskToStage lists the ID once and refuses a missing ID or changed stage", async t => {
  await testDatabase(t);
  await seedTasks({ 7: { name: "Dig" } });
  await createProject({ name: "Garden" });
  await addStage(1, "A");
  assert.equal(await addTaskToStage(1, { id: 1, name: "A" }, 7), true);
  let added;
  assert.equal(await addTaskToStage(1, { id: 1, name: "A" }, 7, revert => { added = revert; }), true);
  assert.equal(added, undefined); // The original stage link belongs to the earlier action.
  assert.deepEqual((await allProjects())[1].stages[0].tasks, [7]);

  const before = await allProjects();
  assert.equal(await addTaskToStage(1, { id: 1, name: "A" }, null), false);
  assert.deepEqual(await allProjects(), before);
  Notice.last = "";
  assert.equal(await addTaskToStage(1, { id: 1, name: "A" }, 99), false);
  assert.match(Notice.last, /project changed/);
  assert.deepEqual(await allProjects(), before);
  await renameStage(1, { id: 1, name: "A" }, "Z");
  const renamed = await allProjects();
  assert.equal(await addTaskToStage(1, { id: 1, name: "A" }, 8), false);
  assert.match(Notice.last, /project changed/);
  assert.deepEqual(await allProjects(), renamed);
});

test("setDue puts the task on a day", async t => {
  await testDatabase(t);
  await seedTasks({ 1: { name: "walk" } }, "- [ ] 1");
  await TaskOperations.schedule(taskStore.catalog[0], "2026-11-12");
  assert.equal(activeLines()[0], "- [ ] 1 [due:: 2026-11-12]");
});

test("newProject saves the cover returned by the uploader", async t => {
  const { app } = await testDatabase(t);
  const file = new File(["image"], "garden.png");
  const upload = async (currentApp, selected) => {
    assert.equal(currentApp, app);
    assert.equal(selected, file);
    return "garden.webp";
  };
  assert.equal(await newProject({ name: " Garden ", status: "idea", cover: file }, upload), 1);
  assert.equal(await newProject({ name: "Shed", cover: null }, upload), 2);
  assert.equal((await allProjects())[1].name, "Garden");
  assert.equal((await allProjects())[1].status, "idea");
  assert.equal((await allProjects())[1].cover, "garden.webp");
  assert.equal((await allProjects())[2].cover, null);
});

test("cover upload failure preserves an existing project and stops creation", async t => {
  const { app } = await testDatabase(t);
  const file = new File(["image"], "new.png"), uploads = [];
  const upload = async (currentApp, selected) => {
    assert.equal(currentApp, app);
    uploads.push(selected);
    return "new.webp";
  };
  await createProject({ name: "Garden", cover: "old.webp" });
  const existing = await readProject(1);
  assert.equal(await editProject(1, { name: "Garden", cover: file }, existing, upload), true);
  assert.equal((await allProjects())[1].cover, "new.webp");
  assert.deepEqual(uploads, [file]);
  const before = await readProject(1);
  const values = { name: "Changed", cover: file };
  const failedUpload = async () => null;
  assert.equal(await editProject(1, values, before, failedUpload), false);
  assert.equal(await newProject(values, failedUpload), null);
  assert.deepEqual((await allProjects()), { 1: before });
});

test("a missing project cannot acquire task links", async t => {
  await testDatabase(t);
  assert.equal(await addTaskToStage(1, { id: 1, name: "A" }, 7), false);
  assert.deepEqual(await allProjects(), {});
});

test("editing a project preserves fresh stages and an existing cover", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden", cover: "old.webp" });
  const before = await readProject(1);
  await addStage(1, "Plant");
  assert.equal(await editProject(1, {
    name: " New garden ", description: "By the fence", showInCalendar: false, cover: null,
  }, before), true);
  assert.deepEqual((await allProjects())[1], {
    id: 1, name: "New garden", description: "By the fence", showInCalendar: false,
    cover: "old.webp", status: "active",
    result: "", notes: "", stages: [{ id: 1, name: "Plant", tasks: [] }],
  });
});

test("editing a changed or deleted project preserves current data", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  const before = await readProject(1);
  const values = { name: "Old form", description: "", cover: null };
  await saveProject(1, { name: "Fresh name" });
  assert.equal(await editProject(1, values, before), false);
  assert.match(Notice.last, /project changed/);
  assert.equal((await allProjects())[1].name, "Fresh name");
  const upload = async () => assert.fail("a project that already changed must not import a cover");
  assert.equal(await editProject(1, {
    ...values, cover: new File(["image"], "garden.png"),
  }, before, upload), false);
  await deleteProject(1, await readProject(1));
  assert.equal(await editProject(1, values, before), false);
  assert.deepEqual((await allProjects()), {});
});

test("editing still checks project fields after importing a cover", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  const before = await readProject(1);
  const values = { name: "Old form", cover: new File(["image"], "garden.png") };
  assert.equal(await editProject(1, values, before, async () => {
    await saveProject(1, { name: "Fresh name" });
    return "garden.webp";
  }), false);
  assert.deepEqual((await allProjects())[1], { ...before, name: "Fresh name" });
});

test("deletion removes the project and preserves tasks, history and other projects", async t => {
  const { files } = await testDatabase(t, vault({ "cover.webp": "image" }));
  const lines = ["- [x] 1 [completion:: 2026-11-13]", "- [ ] 2 [due:: 2026-11-15]"];
  await seedTasks({ 1: { name: "Plant" }, 2: { name: "Water" } }, lines.join("\n"));
  await createProject({ name: "Garden", cover: "cover.webp" });
  await addStage(1, "Plant");
  await addTaskToStage(1, { id: 1, name: "Plant" }, 1);
  await createProject({ name: "Shed" });
  const other = await readProject(2);
  assert.equal(await deleteProject(1, await readProject(1)), true);
  assert.equal(files["cover.webp"], undefined);
  assert.deepEqual(await allProjects(), { 2: other });
  assert.deepEqual(await activeLines(), lines);
  assert.deepEqual(await TaskOperations.read(tables => tables.allRecords()),
    { 1: { name: "Plant" }, 2: { name: "Water" } });
});

test("deletion does not delete a project changed while its dialog is open", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  const before = await readProject(1);
  await addStage(1, "New stage");
  assert.equal(await deleteProject(1, before), false);
  assert.equal((await allProjects())[1].stages.length, 1);
});

test("project deletion trashes only existing and unshared covers", async t => {
  await testDatabase(t, vault({ "a.webp": "i", "b.webp": "i" }));
  const trashed = [], trash = async f => { trashed.push(f.path); };
  const remove = async key => deleteProject(key, await readProject(key), trash);
  await createProject({ name: "One", cover: "a.webp" });
  await createProject({ name: "Two", cover: "a.webp" });
  await createProject({ name: "Three", cover: "b.webp" });
  await createProject({ name: "Four", cover: "gone.webp" });
  await createProject({ name: "Five" });
  await remove(1);
  assert.deepEqual(trashed, []);
  for (const key of [2, 3, 4, 5]) await remove(key);
  assert.deepEqual(trashed, ["a.webp", "b.webp"]);
  assert.deepEqual((await allProjects()), {});
});

test("a project changed while its delete dialog is open keeps its cover", async t => {
  await testDatabase(t, vault({ "a.webp": "i" }));
  const trashed = [];
  await createProject({ name: "One", cover: "a.webp" });
  const before = await readProject(1);
  await addStage(1, "S");
  await deleteProject(1, before, async f => trashed.push(f));
  assert.deepEqual(trashed, []);
});

test("rename and delete a stage by ID and name; tasks and the other stages stay", async t => {
  await testDatabase(t);
  await seedTasks({ 1: { name: "Dig" } });
  await createProject({ name: "Garden" });
  await addStage(1, "A");
  await addStage(1, "B");
  await addTaskToStage(1, { id: 1, name: "A" }, 1);
  assert.equal(await renameStage(1, { id: 1, name: "A" }, " Dig "), true);
  assert.deepEqual((await allProjects())[1].stages[0], { id: 1, name: "Dig", tasks: [1] });
  const before = await allProjects();
  assert.equal(await renameStage(1, { id: 1, name: "Dig" }, null), false);
  assert.equal(await renameStage(1, { id: 1, name: "Dig" }, "  "), false);
  assert.equal(await renameStage(1, { id: 2, name: "Zzz" }, "X"), false);
  assert.match(Notice.last, /project changed/);
  assert.deepEqual(await allProjects(), before);

  assert.equal(await readStage(1, { id: 1, name: "Old" }), null);
  assert.equal(await readStage(9, { id: 1, name: "Dig" }), null);
  const stage = await readStage(1, { id: 1, name: "Dig" });
  assert.deepEqual(stage, { id: 1, name: "Dig", tasks: [1] });
  assert.deepEqual(await allProjects(), before);
  assert.equal(await deleteStage(1, stage, { deleteTasks: false }), true);
  assert.deepEqual((await allProjects())[1].stages, [{ id: 2, name: "B", tasks: [] }]);
});

test("deleting a stage with a stale snapshot keeps its current data", async t => {
  const { image } = await testDatabase(t);
  await seedTasks({}, "- [ ] 1");
  await createProject({ name: "Garden" });
  await addStage(1, "Dig");
  const stage = await readStage(1, { id: 1, name: "Dig" });
  await addTaskToStage(1, { id: 1, name: "Dig" }, 1);
  const before = image();
  assert.equal(await deleteStage(1, stage, { deleteTasks: true }), false);
  assert.equal(await deleteStage(1, stage, { deleteTasks: false }), false);
  assert.match(Notice.last, /project changed/);
  assert.equal(image(), before);
});

test("deleting a stage archives only unused tasks and preserves all history", async t => {
  const kept = ["- [ ] 1 [due:: 2026-11-21]", "- [x] 3 [completion:: 2026-11-12]",
    "- [-] 1 [due:: 2026-11-11] [cancelled:: 2026-11-11]"];
  await testDatabase(t);
  await seedTasks({ 1: { name: "Pool", pool: true }, 2: { name: "Shared" }, 3: { name: "Old" } },
    kept.join("\n"));
  await createProject({ name: "A" });
  await createProject({ name: "B" });
  await addStage(1, "Work");
  await addStage(2, "Other");
  await addTaskToStage(1, { id: 1, name: "Work" }, 1);
  await addTaskToStage(1, { id: 1, name: "Work" }, 2);
  await addTaskToStage(1, { id: 1, name: "Work" }, 3);
  await addTaskToStage(2, { id: 2, name: "Other" }, 2);
  const stage = await readStage(1, { id: 1, name: "Work" });
  assert.equal(await deleteStage(1, stage, { deleteTasks: true }), true);
  assert.deepEqual(await activeLines(), kept);
  assert.deepEqual(await TaskOperations.read(tables => tables.record(1)), { name: "Pool", pool: true });
  assert.equal(taskStore.archived[0].id, 3);
  assert.deepEqual((await allProjects())[2].stages[0].tasks, [2]);
});

test("links accept http(s), default the title to the URL and match it on removal", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  assert.equal(await addLink(1, { title: " Seeds ", url: " https://a.com/x " }), true);
  assert.equal(await addLink(1, { title: "", url: "http://b.com" }), true);
  assert.deepEqual((await allProjects())[1].links, [
    { id: 1, title: "Seeds", url: "https://a.com/x" }, { id: 2, title: "http://b.com", url: "http://b.com" },
  ]);
  const before = await allProjects();
  assert.equal(await addLink(1, { title: "x", url: "javascript:alert(1)" }), false);
  assert.match(Notice.last, /web address/);
  assert.equal(await addLink(1, { title: "", url: " " }), false);
  assert.deepEqual(await allProjects(), before);

  assert.equal(await removeLink(1, { id: 1, url: "http://b.com" }), false);
  assert.equal(await removeLink(1, { id: 1, url: "https://a.com/x" }), true);
  assert.deepEqual((await allProjects())[1].links, [{ id: 2, title: "http://b.com", url: "http://b.com" }]);
});

test("stage deletion retargets journal entries; project deletion checks ownership", async t => {
  await testDatabase(t);
  await createProject({ name: "A" });
  await createProject({ name: "B" });
  await addStage(1, "Work");
  await addStage(2, "Work");
  assert.equal((await allProjects())[2].stages[0].id, 2);
  const owner = { kind: "project", id: 1 };
  const target = { kind: "task", id: 1 };
  await seedTasks({ 1: { name: "Shared" } });
  const at = "2026-12-18T10:00";
  const other = { owner: { kind: "project", id: 2 }, target, text: "Another project", at };
  await seedProjectNotes({ 1: { owner, target: { kind: "stage", id: 1 }, text: "Stage", at },
    2: { owner, target, text: "Task", at }, 3: other });
  assert.equal(await deleteStage(1, await readStage(1, { id: 1, name: "Work" }), {}), true);
  assert.deepEqual((await JournalOperations.index())[0].target, owner);
  await deleteProject(1, await readProject(1));
  assert.deepEqual((await JournalOperations.index()), [{ id: 3, ...other }]);
});

test("renameStage updates the stage matching its ID and original name", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  await addStage(1, "Dig");
  await addStage(1, "Plant");
  const before = await allProjects();
  assert.equal(await renameStage(1, { id: 1, name: "Dig" }, "   "), false);
  assert.equal(await renameStage(1, { id: 1, name: "Dig" }, " Dig "), false);
  assert.equal(await renameStage(1, { id: 2, name: "Dig" }, "Water"), false);
  assert.deepEqual(await allProjects(), before);
  assert.equal(await renameStage(1, { id: 1, name: "Dig" }, " Beds "), true);
  assert.deepEqual((await readProject(1)).stages.map(s => s.name), ["Beds", "Plant"]);
});

test("deleteProject checks its snapshot and keeps shared covers and task history", async t => {
  const history = "- [x] 1 [completion:: 2026-11-13]";
  const { files } = await testDatabase(t, vault({ "cover.webp": "image" }));
  await seedTasks({}, history);
  await createProject({ name: "Garden", cover: "cover.webp" });
  await createProject({ name: "Shed", cover: "cover.webp" });
  const before = await readProject(1);
  await addStage(1, "Dig");
  assert.equal(await deleteProject(1, before), false);
  assert.equal(await deleteProject(1, await readProject(1)), true);
  assert.equal(await readProject(1), null);
  assert.equal(files["cover.webp"], "image");
  assert.deepEqual(await activeLines(), [history]);
  assert.equal(await deleteProject(2, await readProject(2)), true);
  assert.equal(files["cover.webp"], undefined);
});

test("a stale stage editor and its Undo cannot change a replacement with the same name", async t => {
  await testDatabase(t);
  await seedTasks({ 7: { name: "Dig" } });
  const project = await createProject({ name: "Garden" });
  await addStage(project, "Plant");
  const [original] = (await readProject(project)).stages;
  let undo;
  await addTaskToStage(project, original, 7, restore => { undo = restore; });
  const attached = await readStage(project, original);
  await deleteStage(project, attached, { deleteTasks: false });
  assert.equal(await undo(true), false);
  await addStage(project, "Plant");
  const [replacement] = (await readProject(project)).stages;
  await addTaskToStage(project, replacement, 7);

  assert.equal(await renameStage(project, original, "Water"), false);
  assert.equal(await undo(false), false);
  assert.deepEqual((await readProject(project)).stages,
    [{ id: replacement.id, name: "Plant", tasks: [7] }]);
});


test("Undo preserves a newer link to the same task on the same stage", async t => {
  await testDatabase(t);
  await seedTasks({ 7: { name: "Dig" } });
  const project = await createProject({ name: "Garden" });
  await addStage(project, "Plant");
  const [stage] = (await readProject(project)).stages;
  let undoOriginal;
  await addTaskToStage(project, stage, 7, change => { undoOriginal = change; });
  assert.equal(await undoOriginal(false), true);
  await addTaskToStage(project, stage, 7);
  assert.equal(await undoOriginal(false), false);
  assert.deepEqual((await readStage(project, stage)).tasks, [7]);
});

test("a project's memo and journal share a target but keep separate IDs and lifetimes", async t => {
  await testDatabase(t);
  const id = await createProject({ name: "Garden" });
  const target = { kind: "project", id };
  const log = await addNote({ owner: target, target, text: "Planted", at: "2026-12-16T10:00" });
  await saveProject(id, { notes: "Plan" });
  const before = await readProject(id);

  assert.equal(before.notes, "Plan");
  assert.ok(before.noteId && before.noteId !== log);
  assert.equal(await removeNote(before.noteId), false);
  assert.equal(await saveProject(id, { notes: "New plan" }, before), true);
  assert.equal((await readProject(id)).noteId, before.noteId);
  await saveProject(id, { notes: "" });
  assert.equal((await readProject(id)).notes, "");
  await saveProject(id, { notes: "Replacement" });
  assert.equal(await saveProject(id, { notes: "Old editor" }, before), false);
  assert.equal((await readProject(id)).notes, "Replacement");
  assert.deepEqual((await JournalOperations.index()).map(row => row.id), [log]);
  await deleteProject(id, await readProject(id));
  assert.deepEqual(await JournalOperations.index(), []);
});
