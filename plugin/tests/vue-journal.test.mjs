import "./stubs/dom.mjs";
import { seedTasks } from "./stubs/task-data.mjs";
import { seedProjectNotes, seedProjects } from "./stubs/project-data.mjs";
import { editNote, JournalOperations } from "#/pages/projects/operation/journal.js";
import { testDatabase } from "./stubs/database.mjs";
import { useProjectStore } from "#/entities/project/index.js";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Notice } from "obsidian";
import { vault } from "./stubs/vault.mjs";
import { applyConfig } from "#/shared/config/index.js";

const projectStore = useProjectStore();

// A project's journal: the card on its page (the count, the last entry, the two prompts) and the
// window with the timeline (newest first, a filter by what an entry is about, + Entry, ✏️, ×)
let vue, noteStore, openJournal, Card, testWindows, settingsStore, app;

before(async () => {
  HTMLElement.prototype.setText = function (t) { this.textContent = t; };
  HTMLElement.prototype.addClass = function (c) { this.classList.add(c); };
  window.moment = at => ({ format: f => (f === "YYYY-MM-DDTHH:mm" ? "2026-11-20T10:00" : `~${at}`) });
  vue = await import("vue");
  noteStore = (await import("#/pages/projects/index.js")).useNoteStore();
  ({ openJournal } = await import("#/pages/projects/ui/JournalWindow/open.js"));
  Card = (await import("#/pages/projects/ui/ProjectPage/ProjectJournal.vue")).default;
  ({ testWindows } = await import("./stubs/windows.mjs"));
  settingsStore = (await import("#/shared/config/index.js")).useSettingsStore();
});

// made-up: Garden with a stage of two tasks, its three notes and one of another project
const projects = {
  1: { name: "Garden", status: "active", result: "", notes: "", stages: [
    { id: 1, name: "Beds", tasks: [1, 2] }] },
  2: { name: "Shed", status: "idea", stages: [] },
};
const notes = {
  1: { at: "2026-11-01T09:00", owner: { kind: "project", id: 1 },
    target: { kind: "project", id: 1 }, title: "Started", text: "planning", link: "" },
  2: { at: "2026-11-10T18:30", owner: { kind: "project", id: 1 },
    target: { kind: "task", id: 1 }, title: "", text: "dug it", link: "Notes/soil.md" },
  3: { at: "2026-11-05T12:00", owner: { kind: "project", id: 1 },
    target: { kind: "stage", id: 1 }, title: "Beds chosen", text: "", link: "" },
  4: { at: "2026-11-15T12:00", owner: { kind: "project", id: 2 },
    target: { kind: "project", id: 2 }, title: "Shed note", text: "", link: "" },
};

beforeEach(async t => {
  ({ app } = await testDatabase(t, vault({ "Notes/soil.md": "" })));
  await seedTasks({ 1: { name: "dig" }, 2: { name: "rake" } }, "- [ ] 1\n- [ ] 2");
  await seedProjects(projects);
  await seedProjectNotes(notes);
});

const mount = (C, props) => {
  const el = document.body.appendChild(document.createElement("div"));

  vue.createApp(C, props).mount(el);
  return el;
};
const headings = el => [...el.querySelectorAll(".ui-journal__heading")].map(h => h.textContent);
const tick = () => new Promise(r => setTimeout(r));

async function showJournal(windows, project = 1) {
  void openJournal(project);
  return (await windows.next()).wrapper.element;
}

test("the window: entries newest first, a missing title is the target's name", async t => {
  const windows = testWindows();
  t.after(windows.restore);
  const el = await showJournal(windows);

  assert.deepEqual(headings(el), ["dig", "Beds chosen", "Started"]);
  const meta = [...el.querySelectorAll(".ui-journal__meta")].map(m => m.textContent);

  assert.match(meta[0], /Task · dig/);
  assert.equal(el.querySelector(".ui-journal__text").textContent, "dug it");
  assert.equal(el.querySelectorAll(".ui-journal__dot").length, 3);
  assert.equal(el.querySelector(".ui-journal__link").textContent.trim(), "📄 soil");
});

test("the window's filter: what an entry is about, with counts", async t => {
  const windows = testWindows();
  t.after(windows.restore);
  const el = await showJournal(windows);
  const tabs = [...el.querySelectorAll(".ui-tabs button, .ui-tabs__tab")];

  assert.deepEqual(tabs.map(t => t.textContent.trim()),
    ["All · 3", "Project · 1", "Stages · 1", "Tasks · 1"]);
  tabs[2].click();
  await vue.nextTick();
  assert.deepEqual(headings(el), ["Beds chosen"]);
});

test("the window of a project without entries says so", async t => {
  projectStore.projects = new Map([...projectStore.projects, [3, { name: "Kite", stages: [] }]]);
  const windows = testWindows();
  t.after(windows.restore);
  const el = await showJournal(windows, 3);

  assert.match(el.querySelector(".ui-journal__empty").textContent, /No entries yet/);
});

// + Entry and ✏️ open the entry's window (windows/projects/JournalEntryWindow) in the test frame
const entryButton = el => [...el.querySelectorAll("button")].find(b => b.textContent === "+ Entry");

test("+ Entry: About lists the project, its stages and tasks; the note is owned by the project", async () => {
  const windows = testWindows();
  try {
    const el = await showJournal(windows);
    entryButton(el).click();
    const w = await windows.next();

    assert.equal(w.title, "✦ New entry");
    assert.deepEqual(w.wrapper.findAll(".setting-item-name").map(n => n.text()),
      ["About", "Title", "Text", "Note"]);
    const about = w.wrapper.find("select.dropdown");

    assert.deepEqual(about.findAll("option").map(o => o.text()),
      ["Project · Garden", "Stage 01 · Beds", "Task · dig", "Task · rake"]);
    assert.equal(about.element.value, "project:1");
    assert.deepEqual([w.wrapper.find("input"), w.wrapper.find("textarea")]
      .map(i => i.attributes("placeholder")),
    ["empty: the name of what it is about", "what came out of it"]);
    assert.equal(w.wrapper.find(".ui-field-pick__button").text(), "Choose…");
    assert.equal(w.wrapper.find(".ui-window__submit").text(), "Add");
    await about.setValue("stage:1");
    await w.wrapper.find("input").setValue(" ");
    await w.wrapper.find("textarea").setValue("chose beds");
    await w.submit();
  } finally { windows.restore(); }
  const saved = (await JournalOperations.index()).at(-1);

  assert.deepEqual(saved.owner, { kind: "project", id: 1 });
  assert.deepEqual(saved.target, { kind: "stage", id: 1 });
  assert.equal(saved.title, "");
  assert.equal(saved.text, "chose beds");
});

test("+ Entry with nothing written: nothing saved, a Notice says why, the window stays", async () => {
  const windows = testWindows();
  const before = noteStore.notes;

  try {
    const el = await showJournal(windows);
    entryButton(el).click();
    const w = await windows.next();

    await w.submit();
    assert.equal(noteStore.notes, before);
    assert.match(Notice.last, /title, a text or a note/);
    assert.equal(windows.all.length, 2);
  } finally { windows.restore(); }
});

test("✏️ an entry: its fields prefilled, About not asked again, the edit saved", async () => {
  const windows = testWindows();
  try {
    const el = await showJournal(windows);
    el.querySelectorAll(".ui-journal__entry [title=Edit]")[0].click();   // n2, the newest
    const w = await windows.next();

    assert.equal(w.title, "✦ Edit entry");
    assert.deepEqual(w.wrapper.findAll(".setting-item-name").map(n => n.text()),
      ["Title", "Text", "Note", "When"]);
    const [title, when] = w.wrapper.findAll("input");

    assert.equal(title.element.value, "");
    assert.equal(w.wrapper.find("textarea").element.value, "dug it");
    assert.equal(w.wrapper.find(".ui-field-pick__button").text(), "Notes/soil.md");
    assert.equal(when.element.value, "2026-11-10T18:30");
    assert.equal(when.attributes("placeholder"), "YYYY-MM-DDTHH:mm");
    assert.equal(w.wrapper.find(".ui-window__submit").text(), "Save");
    await when.setValue("");
    assert.equal(w.wrapper.find(".ui-window__submit").element.disabled, true);
    await when.setValue("2026-11-10T18:30");
    await title.setValue("Dug the beds");
    await w.submit();
    assert.equal(windows.all.length, 1);
  } finally { windows.restore(); }
  assert.equal((await JournalOperations.index()).find(row => row.id === 2).title, "Dug the beds");
  assert.equal((await JournalOperations.index()).find(row => row.id === 2).link, "Notes/soil.md");
});

test("the card: the count, the last entry in one line, Start and Final", () => {
  const el = mount(Card, { project: 1, stages: [] });

  assert.match(el.querySelector(".ui-project__journal-open").textContent, /🕒\s*3/);
  assert.match(el.querySelector(".ui-project__journal-last").textContent, /dig/);
  const buttons = [...el.querySelectorAll("button")].map(b => b.textContent.trim());

  assert.ok(buttons.includes("🚀 Start") && buttons.includes("📝 Final"));
});

test("saving an older journal editor preserves a newer entry", async t => {
  const windows = testWindows();
  t.after(windows.restore);
  const el = await showJournal(windows);
  el.querySelector(".ui-journal__entry [title=Edit]").click();
  const w = await windows.next();
  const newer = { ...notes[2], text: "Newer text from the other editor" };
  const { title, text, link, at } = newer;
  await editNote(2, { title, text, link, at }, notes[2]);

  await w.wrapper.get('input[placeholder="empty: the name of what it is about"]')
    .setValue("My heading");
  await w.submit();

  assert.deepEqual((await JournalOperations.index()).find(row => row.id === 2), { id: 2, ...newer });
  assert.equal(windows.all.at(-1), w);
  assert.match(Notice.last, /entry changed/);
});

test("both journal openers use the window and its note link closes it", async () => {
  const windows = testWindows();
  const opened = [];
  app.workspace.openLinkText = path => opened.push(path);
  const el = mount(Card, { project: 1, stages: [] });
  try {
    for (const selector of [".ui-project__journal-open", ".ui-project__journal-last"]) {
      el.querySelector(selector).click();
      assert.equal(windows.all.length, 1);
      const w = await windows.next();

      assert.equal(w.title, "🕒 Journal · Garden");
      assert.ok(w.classes.includes("ui-journal-window"));
      assert.equal(w.wrapper.find(".ui-window__submit").exists(), false);
      await w.wrapper.get(".ui-journal__link").trigger("click");
      assert.equal(windows.all.length, 0);
    }
    assert.deepEqual(opened, ["Notes/soil.md", "Notes/soil.md"]);
  } finally { windows.restore(); }
});

test("the card of a project without entries: no last line, the count 0", async () => {
  projectStore.projects = new Map([...projectStore.projects, [3, { name: "Kite", stages: [] }]]);
  const el = mount(Card, { project: 3, stages: [] });

  await tick();
  assert.match(el.querySelector(".ui-project__journal-open").textContent, /0/);
  assert.equal(el.querySelector(".ui-project__journal-last"), null);
});

test("× an entry asks Delete entry? with its heading; closed it stays, else removed", async () => {
  const windows = testWindows();
  try {
    const el = await showJournal(windows);
    const remove = i => el.querySelectorAll(".ui-journal__entry [title=Delete]")[i].click();

    remove(1);
    const w = await windows.next();

    assert.deepEqual(w.props, { title: "Delete entry?", submit: "Delete",
      lines: [{ name: "Entry", text: "Beds chosen" }] });
    await w.close();
    assert.ok((await JournalOperations.index()).find(row => row.id === 3));
    remove(1);
    await (await windows.next()).submit();
    await tick();
    assert.deepEqual((await JournalOperations.index()).map(row => row.id), [1, 2, 4]);
  } finally { windows.restore(); }
});

test("🚀 Start previews the configured prompt and copies only on request", async t => {
  const windows = testWindows();
  const copied = [], start = settingsStore.promptStart;

  Object.defineProperty(navigator, "clipboard", {
    configurable: true, value: { writeText: async text => copied.push(text) },
  });
  applyConfig({ promptStart: "{Project_Name}: {Current_Task_Or_Input}" });
  t.after(() => { applyConfig({ promptStart: start }); windows.restore(); });
  const el = mount(Card, { project: 1, stages: [] });
  const startButton = [...el.querySelectorAll("button")]
    .find(b => b.textContent.trim() === "🚀 Start");

  startButton.click();
  const w = await windows.next();

  assert.equal(w.title, "Golden Compass");
  await w.wrapper.get("textarea").setValue(" sow the beds ");
  await w.wrapper.get(".ui-compass__primary").trigger("click");
  assert.equal(w.wrapper.get("textarea").element.value, "Garden: sow the beds");
  assert.deepEqual(copied, []);
  await w.wrapper.get('[aria-label="Copy"]').trigger("click");
  await w.close();
  assert.deepEqual(copied, ["Garden: sow the beds"]);
  startButton.click();
  await (await windows.next()).close();
  assert.deepEqual(copied, ["Garden: sow the beds"]);
});
