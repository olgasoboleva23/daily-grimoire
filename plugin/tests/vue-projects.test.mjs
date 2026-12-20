import "./stubs/dom.mjs";
import { activeLines } from "./stubs/task-data.mjs";

import { seedTasks } from "./stubs/task-data.mjs";
import { seedProjects } from "./stubs/project-data.mjs";
import { testDatabase } from "./stubs/database.mjs";
import { useTaskStore } from "#/entities/task/index.js";
import { useProjectStore } from "#/entities/project/index.js";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Menu, Notice } from "obsidian";
import { vault } from "./stubs/vault.mjs";
import { saveConfig, Setting, applyConfig } from "#/shared/config/index.js";

const taskStore = useTaskStore();
const projectStore = useProjectStore();

// The Projects tab: its list of project cards (cover, status, description, progress, the next task)
// and a project's page (header, stages, task rows, Result and Notes), and the windows their
// buttons open
let vue, Projects, settingsStore, PROMPT_VARIABLES, Search, testWindows, files, app, io;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-12" });
  vue = await import("vue");
  ({ testWindows } = await import("./stubs/windows.mjs"));
  settingsStore = (await import("#/shared/config/index.js")).useSettingsStore();
  ({ PROMPT_VARIABLES } = await import("#/pages/projects/lib/projects.js"));
  ({ Search } = await import("#/shared/ui/Search/index.ts"));
  Projects = (await import("#/pages/projects/ui/index.vue")).default;
});

// made-up projects: Garden (3 of 8 done, its first stage complete), Shed (no stages), Poem, Kite
beforeEach(async t => {
  const master = ["- [x] 1", "- [x] 2", "- [x] 3", "- [ ] 4", "- [ ] 5", "- [ ] 6", "- [ ] 7", "- [ ] 8"].join("\n");
  const records = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(i => [i, { name: `step ${i}` }]));
  const projects = {
    1: { name: "Garden", status: "active", description: "beds by the wall", cover: null,
      result: "a full basket", notes: "water at dawn",
      stages: [{ id: 1, name: "A", tasks: [1, 2, 3] }, { id: 2, name: "B", tasks: [4, 5, 6, 7, 8] }] },
    2: { name: "Shed", status: "paused", description: "", cover: "Media/shed.webp", stages: [] },
    3: { name: "Poem", status: "idea", description: "", cover: null, stages: [] },
    4: { name: "Kite", status: "done", description: "", cover: null, stages: [] },
  };
  ({ files, app, io } = await testDatabase(t, vault({ "Media/shed.webp": "" })));
  app.vault.getResourcePath = f => `app://x/${f.path}`;
  await seedTasks(records, master);
  await seedProjects(projects);
});

function mount(over = {}) {
  const view = {
    state: vue.reactive({ open: null, filter: "all", ...over }), version: vue.ref(0),
    open: k => { view.state.open = k; },
  };
  const el = document.body.appendChild(document.createElement("div"));
  vue.createApp(Projects, { state: view.state }).provide("ui", {
    go: (_page, params, e) => view.open(params.open, e),
  }).mount(el);
  return { el, view };
}
const cards = el => [...el.querySelectorAll(".ui-projects__card")];
const names = el => cards(el).map(c => c.querySelector(".ui-card__title-inner").textContent);

test("the list: a card per project in file order with its status pill, description, 3/8 and the next task", () => {
  const { el } = mount();
  assert.deepEqual(names(el), ["Garden", "Shed", "Poem", "Kite"]);
  const garden = cards(el)[0];
  assert.equal(garden.querySelector(".ui-status").className, "ui-status ui-status--active");
  assert.equal(garden.querySelector(".ui-status").textContent, "Active");
  assert.equal(garden.querySelector(".ui-projects__description").textContent, "beds by the wall");
  const bar = garden.querySelector("progress.ui-progress__bar");
  assert.equal([bar.value, bar.max].join("/"), "3/8");
  assert.equal(garden.querySelector(".ui-progress__count").textContent, "3/8");
  assert.ok(garden.querySelector(".ui-projects__next .ui-check"));
  assert.equal(garden.querySelector(".ui-projects__next-text").textContent, "step 4");
  assert.equal(el.querySelector(".ui-tabs").textContent, "All · 4Idea · 1Active · 1Paused · 1Done · 1");
});

test("Filter Paused shows only paused projects; All shows every status, Idea and Done too", async () => {
  const { el, view } = mount({ filter: "paused" });
  assert.deepEqual(names(el), ["Shed"]);
  [...el.querySelectorAll(".ui-tabs__tab")].find(b => b.dataset.tab === "all").click();
  await vue.nextTick();
  assert.equal(view.state.filter, "all");
  assert.deepEqual(names(el), ["Garden", "Shed", "Poem", "Kite"]);
});

test("A project with no tasks has no progress bar", () => {
  const shed = cards(mount().el)[1];
  assert.equal(shed.querySelector(".ui-progress"), null);
  assert.equal(shed.querySelector(".ui-projects__next"), null);
});

test("No cover: a block with the word project; a cover: its picture", () => {
  const [garden, shed] = cards(mount().el);
  const block = garden.querySelector(".ui-card__cover--empty");
  assert.equal(block.textContent, "project");
  assert.equal(garden.querySelector("img.ui-card__cover"), null);
  assert.equal(shed.querySelector("img.ui-card__cover").getAttribute("src"), "app://x/Media/shed.webp");
  assert.equal(shed.querySelector(".ui-card__cover--empty"), null);
});

test("a project page: stage buttons, the Links card with its links", () => {
  projectStore.projects = new Map([[1, { id: 1, name: "Garden", status: "active", cover: null,
    links: [{ title: "Seeds", url: "https://example.com/s" }], stages: [{ id: 1, name: "A", tasks: [] }] }]]);
  const el = mount({ open: 1 }).el;
  assert.ok(el.querySelector(".ui-project__stage [aria-label=rename]"));
  assert.ok(el.querySelector(".ui-project__stage [aria-label=delete]"));
  const a = el.querySelector(".ui-project__links a");
  assert.equal([a.textContent, a.getAttribute("href"), a.target].join(" "), "Seeds https://example.com/s _blank");
  assert.equal(el.querySelector(".ui-project__header .ui-card__cover--empty").textContent, "project");
});

test("a project without links field has a Links card with + link only", () => {
  const el = mount({ open: 1 }).el;
  assert.equal(el.querySelectorAll(".ui-project__links a").length, 0);
  assert.match(el.querySelector(".ui-project__links").textContent, /\+ link/);
});

test("Clicking a card sets state.open", () => {
  const { el, view } = mount();
  cards(el)[1].click();
  assert.equal(view.state.open, 2);
});

test("a project card opens through projects.open (the router's step later)", async () => {
  const { el, view } = mount();
  const opened = [], open = view.open;
  view.open = (k, e) => { opened.push(k); assert.ok(e instanceof MouseEvent); open(k); };
  cards(el)[0].click();
  await vue.nextTick();
  assert.deepEqual(opened, [1]);
  assert.ok(el.querySelector(".ui-project"));
  el.querySelector(".ui-project__back").click();
  await vue.nextTick();
  assert.deepEqual(opened, [1, null]);
  assert.deepEqual(names(el), ["Garden", "Shed", "Poem", "Kite"]);
});

test("An open key in the store shows its page; one that isn't shows the list", () => {
  const page = mount({ open: 1 }).el;
  assert.ok(page.querySelector(".ui-project"));
  assert.equal(page.querySelector(".ui-projects"), null);
  const list = mount({ open: 9 }).el;
  assert.equal(list.querySelector(".ui-project"), null);
  assert.deepEqual(names(list), ["Garden", "Shed", "Poem", "Kite"]);
});

test("No projects: UiEmpty 'No projects yet'", () => {
  projectStore.projects = new Map();
  const { el } = mount();
  assert.equal(el.querySelector(".ui-empty").textContent, "✦ No projects yet");
});

test("A filter that matches nothing shows UiEmpty 'No <status> projects'", () => {
  const { el } = mount({ filter: "paused" });
  assert.equal(el.querySelector(".ui-empty"), null);
  projectStore.projects = new Map([[3, { id: 3, name: "Poem", status: "idea", stages: [] }]]);
  const none = mount({ filter: "paused" }).el;
  assert.equal(none.querySelector(".ui-empty").textContent, "✦ No paused projects");
  assert.deepEqual(names(none), []);
});

// the project's page
const saved = () => projectStore.projects.get(1);
const taskLines = () => activeLines().join("\n");
const until = async ok => { for (let i = 0; i < 50 && !ok(); i++) await new Promise(r => setTimeout(r, 2)); };
const stages = el => [...el.querySelectorAll(".ui-project__stage")];
const texts = (el, sel) => [...el.querySelectorAll(sel)].map(e => e.textContent.trim());
const KEPT = "Journal entries are deleted. Tasks, calendar and history stay.";
const button = (el, label) => [...el.querySelectorAll("button")].find(b => b.textContent.trim() === label);

test("the header: the name, status, description, 3/8; ← Projects clears state.open", async () => {
  const { el, view } = mount({ open: 1 });
  const header = el.querySelector(".ui-project__header");
  assert.equal(header.querySelector(".ui-card__title-inner").textContent, "Garden");
  assert.equal(header.querySelector(".ui-status").textContent, "Active");
  assert.equal(header.querySelector(".ui-project__description").textContent, "beds by the wall");
  assert.equal(header.querySelector(".ui-progress__count").textContent, "3/8");
  button(el, "← Projects").click();
  assert.equal(view.state.open, null);
});

test("the status pill: a menu of the four statuses, a pick saves it", async () => {
  const { el } = mount({ open: 1 });
  el.querySelector(".ui-project__status").click();
  assert.deepEqual(Menu.last.items.map(i => i.title), ["Idea", "Active", "Paused", "Done"]);
  assert.deepEqual(Menu.last.items.map(i => i.checked), [false, true, false, false]);
  Menu.last.items[2].click();
  await until(() => saved().status === "paused");
  assert.equal(saved().status, "paused");
});

test("stages numbered 01, 02 with done/total; a complete stage starts folded and shows ✓", async () => {
  const { el } = mount({ open: 1 });
  assert.deepEqual(texts(el, ".ui-project__stage-num"), ["01", "02"]);
  assert.deepEqual(texts(el, ".ui-project__stage-name"), ["A", "B"]);
  assert.deepEqual(texts(el, ".ui-project__stage-count"), ["3/3", "0/5"]);
  const [a, b] = stages(el);
  assert.ok(a.querySelector(".ui-project__stage-done"));
  assert.equal(b.querySelector(".ui-project__stage-done"), null);
  assert.equal(a.querySelectorAll(".ui-project__task").length, 0);
  assert.equal(b.querySelectorAll(".ui-project__task").length, 5);
  a.querySelector(".ui-project__fold").click();
  await vue.nextTick();
  assert.equal(a.querySelectorAll(".ui-project__task").length, 3);
});

test("a task row: checkbox (✅ static when done), TaskText, ✏️ and 📅 on open ones", async () => {
  const { el } = mount({ open: 1 });
  const [a, b] = stages(el);
  a.querySelector(".ui-project__fold").click();
  await vue.nextTick();
  const done = a.querySelector(".ui-project__task"), open = b.querySelector(".ui-project__task");
  assert.equal(done.querySelector(".ui-check").tagName, "SPAN");
  assert.equal(done.querySelector(".ui-check").dataset.mark, "✅");
  assert.match(done.textContent, /step 1/);
  assert.equal(done.querySelector("button"), null);
  assert.equal(open.querySelector(".ui-check").dataset.mark, "☐");
  assert.match(open.textContent, /step 4/);
  assert.deepEqual([...open.querySelectorAll(".ui-btn")].map(x => x.textContent), ["✏️", "📅"]);
  assert.equal(open.querySelector("input.ui-project__date").type, "date");
  open.querySelectorAll(".ui-btn")[1].click();
  assert.deepEqual(Menu.last.items.map(i => i.title), ["Today", "Tomorrow", "Pick a date…"]);
});

async function seedSameNamedTasks() {
  await seedTasks({
    9: { name: "Проверить", difficulty: "easy", area: "body" },
    10: { name: "Проверить", difficulty: "medium", area: "body" },
  }, "- [ ] 9\n- [ ] 10");
  const [first, ...rest] = saved().stages;

  await seedProjects({
    ...Object.fromEntries(projectStore.projects),
    1: { ...saved(), name: "Проект Б", stages: [{ ...first, tasks: [...first.tasks, 9] }, ...rest] },
    2: { ...projectStore.projects.get(2), name: "Проект А",
      stages: [{ id: 3, name: "Подготовка", tasks: [10] }] },
  });
}

function pickTaskSuggestion(t, label) {
  const labels = [];

  function element(tag) {
    const el = document.createElement(tag);
    const add = (childTag, { cls, text }) => {
      const child = el.appendChild(element(childTag));

      child.className = cls ?? "";
      child.textContent = text ?? "";
      return child;
    };

    el.createDiv = attrs => add("div", attrs);
    el.createSpan = attrs => add("span", attrs);
    return el;
  }

  t.mock.method(Search, "pick", async (_app, _hint, find, render) => {
    const choices = find("Проверить");

    for (const choice of choices) {
      const el = element("div");

      render(choice, el);
      labels.push(el.querySelector(".ui-search__row span").textContent);
    }

    return choices[labels.indexOf(label)] ?? null;
  });
  return labels;
}

test("+ task labels same-named tasks by project and attaches the selected ID", async t => {
  await seedSameNamedTasks();
  const labels = pickTaskSuggestion(t, "Проверить · Проект А");
  app.plugins.plugins["obsidian-tasks-plugin"] = {
    apiV1: { editTaskLineModal: async line => line },
  };

  const { el } = mount({ open: 1 });
  button(stages(el)[1], "+ task").click();
  await until(() => saved().stages[1].tasks.includes(10));
  assert.deepEqual(labels, [
    "Проверить · Проект Б", "Проверить · Проект А", "＋ Create “Проверить” in “Проект Б”",
  ]);
  assert.deepEqual(saved().stages[1].tasks, [4, 5, 6, 7, 8, 10]);
  assert.equal(taskStore.catalog.find(task => task.id === 10).plan?.date ?? null, null);
  assert.equal(taskStore.records.get(10).difficulty, "medium");
  await Notice.last.querySelector("button").onclick();
  assert.deepEqual(saved().stages[1].tasks, [4, 5, 6, 7, 8]);
  assert.deepEqual(saved().stages[0].tasks, [1, 2, 3, 9]);
  assert.deepEqual(projectStore.projects.get(2).stages[0].tasks, [10]);
  assert.equal(taskStore.records.get(10).difficulty, "medium");
});

test("+ task creates a distinct same-named task after choosing difficulty and area", async t => {
  await seedSameNamedTasks();
  const windows = testWindows();
  const labels = pickTaskSuggestion(t, "＋ Create “Проверить” in “Проект Б”");
  const native = [];
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: { editTaskLineModal: async l => {
    native.push(l);
    return l;
  } } };

  try {
    const { el } = mount({ open: 1 });
    button(stages(el)[1], "+ task").click();
    await until(() => windows.all.length);
    assert.ok(labels.includes("＋ Create “Проверить” in “Проект Б”"));
    assert.equal(windows.all.length, 1);
    const [w] = windows.all;
    const submit = w.wrapper.get(".ui-window__submit");
    const fields = w.wrapper.findAll(".ui-field");
    const choices = name => fields.find(f => f.get(".setting-item-name").text() === name);

    assert.equal(w.title, "✦ New task");
    assert.equal(submit.text(), "Next →");
    assert.equal(submit.element.disabled, true);
    await choices("Difficulty").get('button[title*="Easy"]').trigger("click");
    assert.equal(submit.element.disabled, true);
    await choices("Area").get('button[title*="Body"]').trigger("click");
    assert.equal(submit.element.disabled, false);
    assert.deepEqual(native, []);
    await w.submit();
    await until(() => saved().stages[1].tasks.includes(11));
    assert.deepEqual(native, ["- [ ] Проверить"]);
    assert.equal(taskStore.records.get(11).name, "Проверить");
    assert.equal(taskStore.records.get(9).name, "Проверить");
    assert.equal(taskStore.records.get(10).name, "Проверить");
    assert.deepEqual(saved().stages[1].tasks, [4, 5, 6, 7, 8, 11]);
    await Notice.last.querySelector("button").onclick();
    assert.deepEqual(saved().stages[1].tasks, [4, 5, 6, 7, 8]);
    assert.equal(taskStore.records.get(11), undefined);
    assert.ok(!taskLines().includes("] 11"));
  } finally { windows.restore(); }
});

test("+ stage submits its name to addStage", async () => {
  const { el } = mount({ open: 1 });
  const input = el.querySelector(".ui-project .ui-add-form__input");
  input.value = "Harvest";
  input.dispatchEvent(new Event("input"));
  await vue.nextTick();
  el.querySelector(".ui-project .ui-add-form__submit").click();
  await until(() => saved().stages.length === 3);
  assert.deepEqual(saved().stages[2], { id: 3, name: "Harvest", tasks: [] });
});

test("Result and Notes show their text; Edit asks in ✦ Notes (lines), saves it", async () => {
  const windows = testWindows();
  try {
    const { el } = mount({ open: 1 });
    assert.equal(el.querySelector(".ui-project__result .ui-project__text").textContent, "a full basket");
    const notes = el.querySelector(".ui-project__notes");
    assert.equal(notes.querySelector(".ui-project__text").textContent, "water at dawn");
    button(notes, "Edit").click();
    const w = await windows.next();
    assert.deepEqual(w.props, { title: "✦ Notes", name: "Notes", type: "lines",
      value: "water at dawn", submit: "Save" });
    await w.wrapper.find("textarea").setValue("water at dusk\n");
    await w.submit();
    await until(() => saved().notes === "water at dusk\n");
    assert.equal(saved().notes, "water at dusk\n");
    assert.equal(saved().result, "a full basket");
    button(el.querySelector(".ui-project__result"), "Edit").click();
    const r = await windows.next();
    assert.equal(r.props.title, "✦ Result");
    await r.close();
    assert.equal(saved().result, "a full basket");
  } finally { windows.restore(); }
});

test("Edit of a project removed while its window is open writes nothing, no throw", async () => {
  const windows = testWindows();
  try {
    const { el } = mount({ open: 1 });
    button(el.querySelector(".ui-project__notes"), "Edit").click();
    const w = await windows.next();
    await seedProjects({});
    await w.wrapper.find("textarea").setValue("late");
    await w.submit();
    await new Promise(r => setTimeout(r, 30));
    assert.equal(projectStore.projects.size, 0);
  } finally { windows.restore(); }
});

test("stage ✏️ asks the new name in ✦ Rename stage, saves it; closed: nothing", async () => {
  const windows = testWindows();
  try {
    const { el } = mount({ open: 1 });
    stages(el)[1].querySelector("[aria-label=rename]").click();
    const w = await windows.next();
    assert.deepEqual(w.props, { title: "✦ Rename stage", name: "Name", value: "B", required: true,
      submit: "Save" });
    await w.wrapper.find("input").setValue(" Planting ");
    await w.submit();
    await until(() => saved().stages[1].name === "Planting");
    assert.deepEqual(saved().stages.map(s => s.name), ["A", "Planting"]);
    const before = saved();
    stages(el)[0].querySelector("[aria-label=rename]").click();
    await (await windows.next()).close();
    await new Promise(r => setTimeout(r, 10));
    assert.equal(saved(), before);
  } finally { windows.restore(); }
});

test("Delete project? names the project and what is kept; closed it stays, else back", async () => {
  const windows = testWindows();
  try {
    const shed = mount({ open: 2 });
    button(shed.el, "Delete project").click();
    const s = await windows.next();
    assert.deepEqual(s.props, { title: "Delete project?", submit: "Delete", lines: [
      { name: "Project", text: "Shed" },
      { name: "Kept", text: `${KEPT} The cover goes to the trash.` },
    ] });
    await s.close();
    await new Promise(r => setTimeout(r, 10));
    assert.equal(shed.view.state.open, 2);
    assert.ok(projectStore.projects.get(2));

    const { el, view } = mount({ open: 1 });
    button(el, "Delete project").click();
    const w = await windows.next();
    assert.equal(w.props.lines[1].text, KEPT);
    await w.submit();
    await until(() => view.state.open === null);
    assert.equal(view.state.open, null);
    assert.equal(saved(), undefined);
    await vue.nextTick();
    assert.deepEqual(names(el), ["Shed", "Poem", "Kite"]);
  } finally { windows.restore(); }
});

// the projects' windows (pages/projects/ui/), opened from their buttons, answered
// through the test frame
const fieldNames = w => w.wrapper.findAll(".setting-item-name").map(n => n.text());
const submitButton = w => w.wrapper.find(".ui-window__submit");
// a made-up Image Converter: every cover becomes Media/<name>.webp
const converter = () => {
  app.plugins.plugins["image-converter"] = {
    settings: { selectedConversionPreset: "WebP",
      conversionPresets: [{ name: "WebP", outputFormat: "WEBP", quality: 80 }] },
    imageProcessor: { processImage: async () => new Uint8Array([1]).buffer },
    supportedImageFormats: { getMimeTypeFromFile: async () => "image/webp",
      getExtensionsFromMimeType: () => ["webp"] },
  };
  app.fileManager.getAvailablePathForAttachment = async name => `Media/${name}`;
  app.vault.createBinary = async (path, data) => { files[path] = data; return { path }; };
};
const chooseFile = async (w, file) => {
  const input = w.wrapper.find("input[type=file]");
  Object.defineProperty(input.element, "files", { value: [file] });
  await input.trigger("change");
};

test("✦ New project: Status lit Active, Create greyed until a name; the cover saved, its page opened", async () => {
  const windows = testWindows(), seen = [];
  app.workspace.getLeavesOfType = () => [{ view: { go: async (...a) => seen.push(a) } }];
  app.workspace.revealLeaf = async () => {};
  try {
    const { el } = mount();
    button(el, "✦ New project").click();
    const w = await windows.next();
    assert.equal(w.title, "✦ New project");
    assert.deepEqual(fieldNames(w), ["Name", "Description", "Cover", "Status"]);
    assert.deepEqual([w.wrapper.find("input.ui-field-text__input"), w.wrapper.find("textarea")]
      .map(i => i.attributes("placeholder")), ["what it is", "a line about it"]);
    assert.equal(w.wrapper.find("input[type=file]").attributes("accept"),
      "image/*,.heic,.heif,.tif,.tiff");
    assert.deepEqual(w.wrapper.findAll(".ui-field-choice").map(c => c.text()),
      ["Idea", "Active", "Paused", "Done"]);
    assert.equal(w.wrapper.find(".mod-cta.ui-field-choice").text(), "Active");
    assert.equal(submitButton(w).text(), "Create");
    assert.equal(submitButton(w).element.disabled, true);

    await w.wrapper.find("input.ui-field-text__input").setValue(" Orchard ");
    await w.wrapper.find("textarea").setValue("apples\npears");
    await w.wrapper.findAll(".ui-field-choice")[0].trigger("click");
    await chooseFile(w, new File(["image"], "orchard.png"));
    await w.submit();
    // no Image Converter: the cover can't be saved, the window stays with what was typed
    assert.match(Notice.last, /image-converter/);
    assert.equal(windows.all.length, 1);
    assert.equal(projectStore.projects.get(5), undefined);

    converter();
    await w.submit();
    await until(() => seen.length);
    const { name, description, status, cover } = projectStore.projects.get(5);
    assert.deepEqual({ name, description, status, cover },
      { name: "Orchard", description: "apples\npears", status: "idea", cover: "Media/orchard.webp" });
    assert.deepEqual(seen, [["projects", { open: 5 }]]);
    assert.equal(windows.all.length, 0);
  } finally { windows.restore(); }
});

test("Edit project: its values from disk and the calendar checkbox; Save writes them", async () => {
  const windows = testWindows();
  try {
    const { el } = mount({ open: 1 });
    button(el, "Edit project").click();
    const w = await windows.next();
    assert.equal(w.title, "✦ Edit project");
    assert.deepEqual(fieldNames(w),
      ["Name", "Description", "Cover", "Show in the calendar’s Projects tab"]);
    assert.equal(w.wrapper.find(".mod-toggle .setting-item-description").text(),
      "Scheduled tasks keep their dates");
    assert.equal(w.wrapper.find("input.ui-field-text__input").element.value, "Garden");
    assert.equal(w.wrapper.find("textarea").element.value, "beds by the wall");
    const check = w.wrapper.find("input[type=checkbox]");
    assert.equal(check.element.checked, true);
    assert.equal(submitButton(w).text(), "Save");

    await w.wrapper.find("input.ui-field-text__input").setValue("Green garden");
    await check.setValue(false);
    await w.submit();
    await until(() => saved().name === "Green garden");
    assert.equal(saved().showInCalendar, false);
    assert.equal(saved().description, "beds by the wall");
    assert.equal(saved().stages.length, 2);
    assert.equal(windows.all.length, 0);

    // An old view can be clicked before it receives a replacement image.
    const edit = button(el, "Edit project");
    const removal = seedProjects({});
    edit.click();
    await removal;
    await until(() => /changed or was deleted/.test(Notice.last));
    assert.match(Notice.last, /changed or was deleted/);
    assert.equal(windows.all.length, 0);
  } finally { windows.restore(); }
});

test("🗑️ a stage: Delete stage? names it; closed nothing, the checkbox archives its unused tasks", async () => {
  const windows = testWindows();
  try {
    const { el } = mount({ open: 1 });
    const master = taskLines();
    stages(el)[0].querySelector("[aria-label=delete]").click();
    const a = await windows.next();
    assert.equal(a.title, "Delete stage?");
    assert.deepEqual(fieldNames(a), ["Stage", "Also archive tasks unused elsewhere"]);
    assert.equal(a.wrapper.find(".ui-field__label").text(), "A");
    assert.equal(a.wrapper.find(".mod-toggle .setting-item-description").text(),
      "Tasks with other plans, links, repeat rules or Pool membership will stay active.");
    assert.equal(a.wrapper.find("input[type=checkbox]").element.checked, false);
    assert.equal(submitButton(a).text(), "Delete");
    await a.close();
    assert.equal(saved().stages.length, 2);

    stages(el)[1].querySelector("[aria-label=delete]").click();
    const b = await windows.next();
    await b.wrapper.find("input[type=checkbox]").setValue(true);
    await b.submit();
    await until(() => saved().stages.length === 1);
    assert.deepEqual(saved().stages.map(s => s.name), ["A"]);
    assert.deepEqual(taskStore.archived.map(task => task.id), [4, 5, 6, 7, 8]);
    assert.equal(taskLines(), master);
  } finally { windows.restore(); }
});

test("+ link: ✦ New link, Add greyed until a URL; not a web address or a failed write: it stays", async () => {
  const windows = testWindows();
  try {
    const { el } = mount({ open: 1 });
    button(el, "+ link").click();
    const w = await windows.next();
    assert.equal(w.title, "✦ New link");
    assert.deepEqual(fieldNames(w), ["Title", "URL"]);
    const [title, url] = w.wrapper.findAll("input");
    assert.deepEqual([title, url].map(i => i.attributes("placeholder")), ["what it is", "https://…"]);
    assert.equal(submitButton(w).text(), "Add");
    assert.equal(submitButton(w).element.disabled, true);

    await title.setValue("Seeds");
    await url.setValue("seeds shop");
    await w.submit();
    assert.match(Notice.last, /web address/);
    assert.equal(windows.all.length, 1);

    io.failing = 1;
    await url.setValue("https://example.com/seeds");
    await w.submit();
    assert.equal(Notice.last, "✦ Not saved (disk)");
    assert.equal(windows.all.length, 1);

    await w.submit();
    assert.deepEqual(saved().links, [{ id: 1, title: "Seeds", url: "https://example.com/seeds" }]);
    assert.equal(windows.all.length, 0);
  } finally { windows.restore(); }
});

test("Промпты: tabs Start and Final, a text and its variables each; Сохранить saves both", async t => {
  const windows = testWindows();
  const { promptStart, promptFinal } = settingsStore;
  t.after(() => { applyConfig({ promptStart, promptFinal }); windows.restore(); });
  await saveConfig({ promptStart: "Start {Project_Name}", promptFinal: "Final" });
  const { el } = mount();
  button(el, "Prompts").click();
  const w = await windows.next();
  assert.equal(w.title, "Project prompts");
  assert.deepEqual(w.wrapper.findAll(".ui-tabs__tab").map(b => b.text()), ["Start", "Final"]);
  const [start, final] = w.wrapper.findAll(".ui-window__pane");
  assert.deepEqual(start.findAll(".setting-item-name").map(n => n.text()), ["Start", "Variables"]);
  assert.deepEqual(final.findAll(".setting-item-name").map(n => n.text()), ["Final", "Variables"]);
  assert.equal(start.find(".ui-field__label").text(), PROMPT_VARIABLES);
  assert.equal(final.find(".ui-field__label").text(), "None. Copied as written.");
  assert.equal(start.find("textarea").element.value, "Start {Project_Name}");
  assert.equal(submitButton(w).text(), "Save");

  await final.find("textarea").setValue("");
  assert.equal(submitButton(w).element.disabled, true);
  await final.find("textarea").setValue(" Wrap up ");
  await w.submit();
  const { promptStart: startText, promptFinal: finalText } = await Setting.all();
  assert.deepEqual({ promptStart: startText, promptFinal: finalText },
    { promptStart: "Start {Project_Name}", promptFinal: "Wrap up" });
  assert.equal(windows.all.length, 0);
});

test("project compass previews only the selected fields, lets me edit and copy before opening Google", async t => {
  const windows = testWindows();
  const { promptStart, promptFinal } = settingsStore;
  const clipboard = t.mock.method(navigator.clipboard, "writeText", async () => {});
  t.after(() => { applyConfig({ promptStart, promptFinal }); windows.restore(); });
  applyConfig({ promptStart: "{Project_Name}\n{Project_Result}\n{Project_Notes}\n{Current_Task_Or_Input}", promptFinal: "Wrap up" });
  const { el } = mount({ open: 1 });
  el.querySelector(".ui-project__journal .ui-compass-button").click();
  const { wrapper } = await windows.next();
  const input = () => wrapper.get("textarea");
  const primary = () => wrapper.get(".ui-compass__primary");
  assert.equal(document.activeElement, input().element);
  await input().setValue("Choose seeds");
  await primary().trigger("click");
  assert.equal(input().element.value, "Garden\na full basket\nChoose seeds");
  await wrapper.get('[aria-label="Copy"]').trigger("click");
  assert.equal(clipboard.mock.calls[0].arguments[0], "Garden\na full basket\nChoose seeds");
  assert.equal(Notice.last, "Prompt copied");
  await wrapper.get(".ui-compass__actions button").trigger("click");
  const fields = wrapper.findAll("input");
  await fields[0].setValue(false);
  await fields[2].setValue(true);
  await fields[4].setValue(true);
  await primary().trigger("click");
  const draft = input().element.value;
  assert.ok(draft.startsWith("a full basket\nwater at dawn\nChoose seeds"));
  assert.match(draft, /✓ step 1/);
  assert.match(draft, /– step 4/);
  await input().setValue("План & погода? #1");
  const link = new URL(primary().attributes("href"));
  assert.equal(link.searchParams.get("q"), "План & погода? #1");
  await wrapper.get('[aria-label="Final"]').trigger("click");
  await primary().trigger("click");
  assert.equal(clipboard.mock.calls[1].arguments[0], "Wrap up");
  await wrapper.get('[aria-label="Your question"]').trigger("click");
  assert.equal(input().element.value, "");
});
