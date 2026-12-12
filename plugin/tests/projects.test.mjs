import { seedTasks } from "./stubs/task-data.mjs";
import { seedProjectNotes } from "./stubs/project-data.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { projects } from "#/entities/project/model/repository/projects.js";
import { notes } from "#/pages/projects/model/repository/notes.js";
// Project writes with an in-memory vault and made-up projects, tasks and covers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { vault } from "./stubs/vault.mjs";
import { taskDatabase, taskStore, setDue } from "#/entities/task/index.js";
import {
  createProject, saveProject, addStage, addTaskToStage, newProject, editProject, readStage, addLink, removeLink, readProject, renameStage,
} from "#/entities/project/index.js";
import { deleteStage } from "#/pages/projects/scenario/deleteStage.js";
import { deleteProject } from "#/pages/projects/scenario/deleteProject.js";

test("createProject: p1 then p2, the full shape, status active by default", async t => {
  await testDatabase(t);
  assert.equal(await createProject({ name: "Garden", description: "beds" }), "p1");
  assert.equal(await createProject({ name: "Shed", status: "idea", cover: "a.webp" }), "p2");
  assert.deepEqual((await projects.all()).p1, {
    name: "Garden", status: "active", description: "beds", result: "", notes: "",
    cover: null, stages: [],
  });
  assert.equal((await projects.all()).p2.status, "idea");
  assert.equal((await projects.all()).p2.cover, "a.webp");
});

test("saveProject merges fields and keeps the rest", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  await saveProject("p1", { notes: "x" });
  assert.equal((await projects.all()).p1.notes, "x");
  assert.equal((await projects.all()).p1.name, "Garden");
});

test("addStage appends", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  await addStage("p1", "A");
  await addStage("p1", "B");
  assert.deepEqual((await projects.all()).p1.stages, [
    { id: "st1", name: "A", tasks: [] }, { id: "st2", name: "B", tasks: [] },
  ]);
});

test("saveProject and addStage on a missing key write nothing", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  const before = await projects.all();
  await saveProject("p9", { notes: "x" });
  assert.equal(await addStage("p9", "A"), false);
  assert.deepEqual(await projects.all(), before);
});

test("addTaskToStage lists the ID once and refuses a missing ID or changed stage", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  await addStage("p1", "A");
  assert.equal(await addTaskToStage("p1", 0, "A", "t7"), true);
  let added;
  assert.equal(await addTaskToStage("p1", 0, "A", "t7", revert => { added = revert; }), true);
  assert.equal(added, undefined); // The original stage link belongs to the earlier action.
  assert.deepEqual((await projects.all()).p1.stages[0].tasks, ["t7"]);

  const before = await projects.all();
  assert.equal(await addTaskToStage("p1", 0, "A", null), false);
  assert.deepEqual(await projects.all(), before);
  await renameStage("p1", 0, "A", "Z");
  const renamed = await projects.all();
  assert.equal(await addTaskToStage("p1", 0, "A", "t8"), false);
  assert.match(Notice.last, /project changed/);
  assert.deepEqual(await projects.all(), renamed);
});

test("setDue puts the task on a day", async t => {
  await testDatabase(t);
  await seedTasks({ t1: { name: "walk" } }, "- [ ] t1");
  await setDue(taskStore.tasks[0], "2026-11-12");
  assert.equal((await taskDatabase.read(tables => tables.rows()))[0].raw, "- [ ] t1 [due:: 2026-11-12]");
});

test("newProject saves the cover returned by the uploader", async t => {
  const { app } = await testDatabase(t);
  const file = new File(["image"], "garden.png");
  const upload = async (currentApp, selected) => {
    assert.equal(currentApp, app);
    assert.equal(selected, file);
    return "garden.webp";
  };
  assert.equal(await newProject({ name: " Garden ", status: "idea", cover: file }, upload), "p1");
  assert.equal(await newProject({ name: "Shed", cover: null }, upload), "p2");
  assert.equal((await projects.all()).p1.name, "Garden");
  assert.equal((await projects.all()).p1.status, "idea");
  assert.equal((await projects.all()).p1.cover, "garden.webp");
  assert.equal((await projects.all()).p2.cover, null);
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
  const existing = await readProject("p1");
  assert.equal(await editProject("p1", { name: "Garden", cover: file }, existing, upload), true);
  assert.equal((await projects.all()).p1.cover, "new.webp");
  assert.deepEqual(uploads, [file]);
  const before = await readProject("p1");
  const values = { name: "Changed", cover: file };
  const failedUpload = async () => null;
  assert.equal(await editProject("p1", values, before, failedUpload), false);
  assert.equal(await newProject(values, failedUpload), null);
  assert.deepEqual((await projects.all()), { p1: before });
});

test("a missing project cannot acquire task links", async t => {
  await testDatabase(t);
  assert.equal(await addTaskToStage("p1", 0, "A", "t7"), false);
  assert.deepEqual(await projects.all(), {});
});

test("editing a project preserves fresh stages and an existing cover", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden", cover: "old.webp" });
  const before = await readProject("p1");
  await addStage("p1", "Plant");
  assert.equal(await editProject("p1", {
    name: " New garden ", description: "By the fence", showInCalendar: false, cover: null,
  }, before), true);
  assert.deepEqual((await projects.all()).p1, {
    name: "New garden", description: "By the fence", showInCalendar: false,
    cover: "old.webp", status: "active",
    result: "", notes: "", stages: [{ id: "st1", name: "Plant", tasks: [] }],
  });
});

test("editing a changed or deleted project preserves current data", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  const before = await readProject("p1");
  const values = { name: "Old form", description: "", cover: null };
  await saveProject("p1", { name: "Fresh name" });
  assert.equal(await editProject("p1", values, before), false);
  assert.match(Notice.last, /project changed/);
  assert.equal((await projects.all()).p1.name, "Fresh name");
  const upload = async () => assert.fail("a project that already changed must not import a cover");
  assert.equal(await editProject("p1", {
    ...values, cover: new File(["image"], "garden.png"),
  }, before, upload), false);
  await projects.remove("p1");
  assert.equal(await editProject("p1", values, before), false);
  assert.deepEqual((await projects.all()), {});
});

test("editing still checks project fields after importing a cover", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  const before = await readProject("p1");
  const values = { name: "Old form", cover: new File(["image"], "garden.png") };
  assert.equal(await editProject("p1", values, before, async () => {
    await saveProject("p1", { name: "Fresh name" });
    return "garden.webp";
  }), false);
  assert.deepEqual((await projects.all()).p1, { ...before, name: "Fresh name" });
});

test("deletion removes the project and preserves tasks, history and other projects", async t => {
  const { files } = await testDatabase(t, vault({ "cover.webp": "image" }));
  const lines = ["- [x] t1 [completion:: 2026-11-13]", "- [ ] t2 [due:: 2026-11-15]"];
  await seedTasks({ t1: { name: "Plant" }, t2: { name: "Water" } }, lines.join("\n"));
  await createProject({ name: "Garden", cover: "cover.webp" });
  await addStage("p1", "Plant");
  await addTaskToStage("p1", 0, "Plant", "t1");
  await createProject({ name: "Shed" });
  const other = await readProject("p2");
  assert.equal(await deleteProject("p1", await readProject("p1")), true);
  assert.equal(files["cover.webp"], undefined);
  assert.deepEqual(await projects.all(), { p2: other });
  assert.deepEqual(await taskDatabase.read(tables => tables.rows().map(row => row.raw)), lines);
  assert.deepEqual(await taskDatabase.read(tables => tables.allRecords()),
    { t1: { name: "Plant" }, t2: { name: "Water" } });
});

test("deletion does not delete a project changed while its dialog is open", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  const before = await readProject("p1");
  await addStage("p1", "New stage");
  assert.equal(await deleteProject("p1", before), false);
  assert.equal((await projects.all()).p1.stages.length, 1);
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
  await remove("p1");
  assert.deepEqual(trashed, []);
  for (const key of ["p2", "p3", "p4", "p5"]) await remove(key);
  assert.deepEqual(trashed, ["a.webp", "b.webp"]);
  assert.deepEqual((await projects.all()), {});
});

test("a project changed while its delete dialog is open keeps its cover", async t => {
  await testDatabase(t, vault({ "a.webp": "i" }));
  const trashed = [];
  await createProject({ name: "One", cover: "a.webp" });
  const before = await readProject("p1");
  await addStage("p1", "S");
  await deleteProject("p1", before, async f => trashed.push(f));
  assert.deepEqual(trashed, []);
});

test("rename and delete a stage by index and name; tasks and the other stages stay", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  await addStage("p1", "A");
  await addStage("p1", "B");
  await addTaskToStage("p1", 0, "A", "t1");
  assert.equal(await renameStage("p1", 0, "A", " Dig "), true);
  assert.deepEqual((await projects.all()).p1.stages[0], { id: "st1", name: "Dig", tasks: ["t1"] });
  const before = await projects.all();
  assert.equal(await renameStage("p1", 0, "Dig", null), false);
  assert.equal(await renameStage("p1", 0, "Dig", "  "), false);
  assert.equal(await renameStage("p1", 1, "Zzz", "X"), false);
  assert.match(Notice.last, /project changed/);
  assert.deepEqual(await projects.all(), before);

  assert.equal(await readStage("p1", 0, "Old"), null);
  assert.equal(await readStage("p9", 0, "Dig"), null);
  const stage = await readStage("p1", 0, "Dig");
  assert.deepEqual(stage, { id: "st1", name: "Dig", tasks: ["t1"] });
  assert.deepEqual(await projects.all(), before);
  assert.equal(await deleteStage("p1", 0, stage, { deleteTasks: false }), true);
  assert.deepEqual((await projects.all()).p1.stages, [{ id: "st2", name: "B", tasks: [] }]);
});

test("deleting a stage with a stale snapshot keeps its current data", async t => {
  const { image } = await testDatabase(t);
  await seedTasks({}, "- [ ] t1");
  await createProject({ name: "Garden" });
  await addStage("p1", "Dig");
  const stage = await readStage("p1", 0, "Dig");
  await addTaskToStage("p1", 0, "Dig", "t1");
  const before = image();
  assert.equal(await deleteStage("p1", 0, stage, { deleteTasks: true }), false);
  assert.equal(await deleteStage("p1", 0, stage, { deleteTasks: false }), false);
  assert.match(Notice.last, /project changed/);
  assert.equal(image(), before);
});

test("deleting stage tasks removes only its exclusive open undated copies", async t => {
  const kept = ["- [ ] t1 [due:: 2026-11-21]", "- [ ] t1 [start:: 2026-11-21]",
    "- [x] t1", "- [-] t1", "- [ ] t2"];
  await testDatabase(t);
  await seedTasks({ t1: { pool: true } }, ["- [ ] t1", "- [ ] t1 [created:: 2026-11-19]", ...kept].join("\n"));
  await createProject({ name: "A" });
  await createProject({ name: "B" });
  await addStage("p1", "Work");
  await addStage("p2", "Other");
  await addTaskToStage("p1", 0, "Work", "t1");
  await addTaskToStage("p1", 0, "Work", "t2");
  await addTaskToStage("p2", 0, "Other", "t2");
  const stage = await readStage("p1", 0, "Work");
  assert.equal(await deleteStage("p1", 0, stage, { deleteTasks: true }), true);
  assert.deepEqual(await taskDatabase.read(tables => tables.rows().map(row => row.raw)), kept);
  assert.deepEqual(await taskDatabase.read(tables => tables.record("t1")), { pool: true });
  assert.deepEqual((await projects.all()).p2.stages[0].tasks, ["t2"]);
});

test("links accept http(s), default the title to the URL and match it on removal", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  assert.equal(await addLink("p1", { title: " Seeds ", url: " https://a.com/x " }), true);
  assert.equal(await addLink("p1", { title: "", url: "http://b.com" }), true);
  assert.deepEqual((await projects.all()).p1.links, [
    { title: "Seeds", url: "https://a.com/x" }, { title: "http://b.com", url: "http://b.com" },
  ]);
  const before = await projects.all();
  assert.equal(await addLink("p1", { title: "x", url: "javascript:alert(1)" }), false);
  assert.match(Notice.last, /web address/);
  assert.equal(await addLink("p1", { title: "", url: " " }), false);
  assert.deepEqual(await projects.all(), before);

  assert.equal(await removeLink("p1", 0, "http://b.com"), false);
  assert.equal(await removeLink("p1", 0, "https://a.com/x"), true);
  assert.deepEqual((await projects.all()).p1.links, [{ title: "http://b.com", url: "http://b.com" }]);
});

test("stage deletion retargets journal entries; project deletion checks ownership", async t => {
  await testDatabase(t);
  await createProject({ name: "A" });
  await createProject({ name: "B" });
  await addStage("p1", "Work");
  await addStage("p2", "Work");
  assert.equal((await projects.all()).p2.stages[0].id, "st2");
  const owner = { kind: "project", id: "p1" };
  const target = { kind: "task", id: "t1" };
  const other = { owner: { kind: "project", id: "p2" }, target };
  await seedProjectNotes({ n1: { owner, target: { kind: "stage", id: "st1" } },
    n2: { owner, target }, n3: other, n4: { owner: null, target } });
  assert.equal(await deleteStage("p1", 0, await readStage("p1", 0, "Work"), {}), true);
  assert.deepEqual((await notes.all()).n1.target, owner);
  await deleteProject("p1", await readProject("p1"));
  assert.deepEqual((await notes.all()), { n3: other, n4: { owner: null, target } });
});

test("renameStage writes a new name only while the original stage is at the index", async t => {
  await testDatabase(t);
  await createProject({ name: "Garden" });
  await addStage("p1", "Dig");
  await addStage("p1", "Plant");
  const before = await projects.all();
  assert.equal(await renameStage("p1", 0, "Dig", "   "), false);
  assert.equal(await renameStage("p1", 0, "Dig", " Dig "), false);
  assert.equal(await renameStage("p1", 1, "Dig", "Water"), false);
  assert.deepEqual(await projects.all(), before);
  assert.equal(await renameStage("p1", 0, "Dig", " Beds "), true);
  assert.deepEqual((await readProject("p1")).stages.map(s => s.name), ["Beds", "Plant"]);
});

test("deleteProject checks its snapshot and keeps shared covers and task history", async t => {
  const history = "- [x] t1 [completion:: 2026-11-13]";
  const { files } = await testDatabase(t, vault({ "cover.webp": "image" }));
  await seedTasks({}, history);
  await createProject({ name: "Garden", cover: "cover.webp" });
  await createProject({ name: "Shed", cover: "cover.webp" });
  const before = await readProject("p1");
  await addStage("p1", "Dig");
  assert.equal(await deleteProject("p1", before), false);
  assert.equal(await deleteProject("p1", await readProject("p1")), true);
  assert.equal(await readProject("p1"), null);
  assert.equal(files["cover.webp"], "image");
  assert.deepEqual(await taskDatabase.read(tables => tables.rows().map(row => row.raw)), [history]);
  assert.equal(await deleteProject("p2", await readProject("p2")), true);
  assert.equal(files["cover.webp"], undefined);
});
