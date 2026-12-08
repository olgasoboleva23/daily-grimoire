import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { mountCard } from "./stubs/widget.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { TASKS } from "#/shared/config/index.js";

let QuestsCard, loadQuests;
const MASTER = `${TASKS}/Master.md`;
const dv = day => ({ current: () => ({ date: { toFormat: () => day } }) });
const tick = () => new Promise(r => setImmediate(r));

before(async () => {
  window.moment = () => ({ format: () => "2026-11-09" });
  QuestsCard = (await import("#/widgets/quests/ui/index.vue")).default;
  ({ loadQuests } = await import("#/widgets/quests/lib/quests.js"));
});

const NOTE = [
  "- [ ] t3 [due:: 2026-11-09]", "- [ ] t2 [due:: 2026-11-09]", "- [ ] t1 [due:: 2026-11-10]",
  "- [x] t4 [due:: 2026-11-09] [completion:: 2026-11-09]",
].join("\n");
const seed = () => {
  setMaster(NOTE);
  setTaskRecords({
    t1: { name: "later" }, t2: { name: "Walk", area: "body" },
    t3: { name: "Read", area: "mind" }, t4: { name: "Tea", area: "rest" },
  });
};

test("loadQuests: the day's open tasks (by area, then name), then its done ones", async () => {
  seed();
  const q = await loadQuests({ dv: dv("2026-11-09") });
  assert.equal(q.day, "2026-11-09");
  assert.deepEqual(q.open.map(r => r.label), ["🌺 Walk", "🔮 Read"]);
  assert.deepEqual(q.done.map(r => [r.label, r.done]), [["🌙 Tea", true]]);
});

test("loadQuests: a task with a time carries its mark and goes after the untimed ones", async () => {
  setMaster("- [ ] t1 [due:: 2026-11-09]\n- [ ] t2 [due:: 2026-11-09]\n- [ ] t3 [due:: 2026-11-09]");
  setTaskRecords({ t1: { name: "Eve", daytime: "evening" }, t2: { name: "Dawn", daytime: "morning" }, t3: { name: "Any" } });
  const q = await loadQuests({ dv: dv("2026-11-09") });
  assert.deepEqual(q.open.map(r => r.label), ["🌅 Dawn", "Any", "🌙 Eve"]);
});

test("QuestsCard: a row per task, a tick toggles the line through Tasks; an empty day says so", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { files, app } = vault({ [MASTER]: NOTE });
  app.plugins = { plugins: { "obsidian-tasks-plugin": { apiV1: {
    executeToggleTaskDoneCommand: line => line.replace("[ ]", "[x]"),
  } } } };
  seed();
  const data = await loadQuests({ dv: dv("2026-11-09") });
  const w = mountCard(QuestsCard, data);
  assert.equal(w.findAll(".ui-quests__row").length, 3);
  assert.equal(w.findAll(".ui-quests__row--done").length, 1);
  await w.find(".ui-quests__row .ui-check").trigger("click");
  assert.match(w.text(), /5 с.*Отменить/);
  t.mock.timers.tick(5000); await tick(); await tick();
  assert.equal(files[MASTER].split("\n")[1], "- [x] t2 [due:: 2026-11-09]");
  const empty = mountCard(QuestsCard, { day: "x", open: [], done: [] });
  assert.ok(empty.find(".ui-empty").exists());
});
