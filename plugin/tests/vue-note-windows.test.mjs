import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Notice, Platform } from "obsidian";
import { vault } from "./stubs/vault.mjs";
import { testDatabase, readMeasurements } from "./stubs/database.mjs";
import { PURCHASES_JSON } from "#/shared/config/index.js";

// The Cmd+P windows of new notes, journals, the shop and the pomodoro's lengths
// opened through the test frame as their openers do, and the commands that open them.
let openWindow, testWindows, KINDS, registerCommands, windows, win;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-20" });
  ({ openWindow } = await import("#/shared/ui/Window/index.ts"));
  ({ testWindows } = await import("./stubs/windows.mjs"));
  const docs = await import("#/entities/doc/index.js");
  KINDS = docs.KINDS;
  ({ registerCommands } = await import("#/app/commands.ts"));
  win = {
    item: docs.CollectionItemWindow,
    journal: (await import("#/entities/weight/index.js")).NewJournalWindow,
    buy: (await import("#/features/buy-reward/index.js")).BuyRewardWindow,
    pomodoro: (await import("#/widgets/pomodoro/ui/PomodoroWindow/index.vue")).default,
  };
  windows = testWindows();
});
after(() => windows.restore());

const names = w => w.wrapper.findAll(".setting-item-name").map(n => n.text());
const button = w => w.wrapper.find(".ui-window__submit");
const greyed = w => button(w).element.disabled;
const choices = (w, n) => w.wrapper.findAll(".ui-field")[n].findAll(".ui-field-choice");
const lit = (w, n) => choices(w, n).filter(c => c.classes("mod-cta")).map(c => c.text());
const inputs = w => w.wrapper.findAll("input, textarea.ui-field-text__input");

test("New watch item: Title, Type, Status (to watch lit), Rating 1–10; needs a type", async () => {
  const { files } = vault();
  const running = openWindow(win.item, { kind: "watch", dir: KINDS.watch.folder });
  const w = await windows.next();

  assert.equal(w.title, "✦ New watch item");
  assert.deepEqual(names(w), ["Title", "Type", "Status", "Rating"]);
  assert.equal(inputs(w)[0].attributes("placeholder"), "title");
  assert.deepEqual(choices(w, 1).map(c => c.text()), KINDS.watch.types.map(t => t.label));
  assert.deepEqual(lit(w, 1), []);
  assert.deepEqual(lit(w, 2), ["to watch"]);
  assert.deepEqual(choices(w, 3).map(c => c.text()),
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  assert.deepEqual(lit(w, 3), []);
  assert.equal(button(w).text(), "Create");

  await inputs(w)[0].setValue(" Moon Tales ");
  assert.equal(greyed(w), true);   // no type yet
  await choices(w, 1)[5].trigger("click");
  assert.equal(greyed(w), false);   // the rating is optional
  await choices(w, 3)[6].trigger("click");
  await w.submit();

  const path = `${KINDS.watch.folder}/Moon Tales.md`;
  assert.deepEqual(await running, { path });
  assert.match(files[path], /^---\ntype: watch\nmedia_type: anime\nstatus: to_watch\nrating: 7\n/);
});

test("New game: a Genre text instead of the Type; Create needs only the title", async () => {
  const { files } = vault();
  const running = openWindow(win.item, { kind: "game", dir: KINDS.game.folder });
  const w = await windows.next();

  assert.equal(w.title, "✦ New game");
  assert.deepEqual(names(w), ["Title", "Genre", "Status", "Rating"]);
  assert.deepEqual(inputs(w).map(i => i.attributes("placeholder")), ["title", "optional"]);
  assert.deepEqual(lit(w, 2), ["to play"]);
  assert.equal(greyed(w), true);
  await inputs(w)[0].setValue("Star Garden");
  await inputs(w)[1].setValue("cozy");
  assert.equal(greyed(w), false);
  await w.submit();

  const path = `${KINDS.game.folder}/Star Garden.md`;
  assert.deepEqual(await running, { path });
  assert.match(files[path], /\nstatus: to_play\ngenre: cozy\nrating:\nhours:\n/);
});

test("New journal: Title, a list of reasons, Days after a meal 0; Create greyed without a title",
  async t => {
    await testDatabase(t);
    const running = openWindow(win.journal);
    const w = await windows.next();

    assert.equal(w.title, "✦ New journal");
    assert.deepEqual(names(w), ["Title", "Reasons", "Days after a meal"]);
    assert.deepEqual(w.wrapper.findAll(".ui-field-list__line--head .ui-field-list__cell")
      .map(c => c.text()), ["Reason", ""]);
    assert.deepEqual(inputs(w).map(i => i.attributes("placeholder")),
      ["Высыпания", "🍰 сладкое", "0"]);
    assert.equal(inputs(w)[2].element.value, "0");
    assert.equal(button(w).text(), "Create");
    assert.equal(greyed(w), true);

    await inputs(w)[0].setValue("Skin");
    await inputs(w)[1].setValue("🍰 sweets");
    await w.wrapper.find(".ui-field-list__more button").trigger("click");
    await w.wrapper.find(".ui-field-list__more button").trigger("click");
    await inputs(w)[2].setValue("😴 sleep");
    await inputs(w)[4].setValue("1");
    assert.equal(greyed(w), false);
    await w.submit();

    const id = await running;
    assert.equal(id, "j1");
    assert.deepEqual((await readMeasurements()).journals[id],
      { name: "Skin", reasons: ["🍰 sweets", "😴 sleep"], lag: 1, entries: {} });
  });

test("Buy reward: Name and a number Cost required; not enough gold: a notice, false", async () => {
  const { files } = vault();
  setMaster("- [x] t1");
  setTaskRecords({ t1: { difficulty: "epic" } });
  const poor = openWindow(win.buy);
  const w = await windows.next();

  assert.equal(w.title, "✦ Buy reward");
  assert.deepEqual(names(w), ["Name", "Cost"]);
  assert.deepEqual(inputs(w).map(i => i.attributes("placeholder")), ["what you bought", "coins"]);
  assert.equal(inputs(w)[1].attributes("type"), "number");
  assert.equal(button(w).text(), "Buy");
  assert.equal(greyed(w), true);
  await inputs(w)[0].setValue("Kite");
  assert.equal(greyed(w), true);
  await inputs(w)[1].setValue("100000");
  await w.submit();
  assert.equal(await poor, false);
  assert.equal(Notice.last, "✦ Not enough gold for Kite");
  assert.equal(PURCHASES_JSON in files, false);

  const rich = openWindow(win.buy);
  const again = await windows.next();

  await inputs(again)[0].setValue("Tea");
  await inputs(again)[1].setValue("1");
  await again.submit();
  assert.equal(await rich, true);
  assert.deepEqual(JSON.parse(files[PURCHASES_JSON]).p1, { date: "2026-11-20", name: "Tea", price: 1 });
  setMaster("");
  setTaskRecords({});
});

test("Mobile Pomodoro & Meditation: lengths from the settings, Save greyed while one is empty or 0",
  async t => {
    Platform.isMobile = true;
    t.after(() => { Platform.isMobile = false; });
    const settings = { focusMin: 25, breakMin: 5, meditationMin: 10, music: "bells", extra: 1 };
    const running = openWindow(win.pomodoro, { settings });
    const w = await windows.next();

    assert.equal(w.title, "✦ Pomodoro & Meditation");
    const durations = w.wrapper.findAll('input[type="number"]');
    assert.deepEqual(durations.map(i => i.element.value), ["25", "5", "10"]);
    assert.ok(w.wrapper.get('[aria-label="Станция"]').text().includes("Радио 7"));
    const bells = w.wrapper.get('button[title="Bells"]');
    assert.ok(bells.classes("mod-cta"));
    await w.wrapper.get('button[title="—"]').trigger("click");
    await w.wrapper.get('button[aria-label="YouTube"]').trigger("click");
    assert.ok(w.wrapper.get('[aria-label="Ссылка YouTube"]').element.value.includes("youtube.com"));
    const clips = w.wrapper.get('[aria-label="Сохранённые ссылки"]');
    await clips.setValue("add");
    await w.wrapper.get('[aria-label="Название записи"]').setValue("Quiet music");
    await w.wrapper.get('[aria-label="Ссылка YouTube"]').setValue("https://radio.example/live");
    assert.equal(greyed(w), true);
    const url = "https://youtu.be/CG6DV2tH2SI?t=138";
    await w.wrapper.get('[aria-label="Ссылка YouTube"]').setValue(url);
    assert.equal(greyed(w), false);
    await durations[1].setValue("");
    assert.equal(greyed(w), true);
    await durations[1].setValue("0");
    assert.equal(greyed(w), true);
    await durations[1].setValue("7");
    assert.equal(greyed(w), false);
    await w.submit();
    const { player, ...lengths } = await running;
    assert.equal(player.source, "youtube");
    assert.deepEqual(player.clips[player.clip], { name: "Quiet music", url });
    assert.deepEqual(lengths, { focusMin: 25, breakMin: 7, meditationMin: 10, music: null, extra: 1 });
    assert.equal(settings.breakMin, 5);   // the settings given are not changed
  });

test("mobile radio settings accept a named stream, restore it on reopen and allow abandoning an invalid draft", async t => {
  Platform.isMobile = true;
  t.after(() => { Platform.isMobile = false; });
  const settings = { focusMin: 25, breakMin: 5, meditationMin: 10, player: { source: "radio", station: 3 } };
  const opening = openWindow(win.pomodoro, { settings });
  const w = await windows.next();
  const select = w.wrapper.get('[aria-label="Станция"]');
  assert.match(select.element.selectedOptions[0].textContent, /Радио 7/);
  await select.setValue("add");
  const stream = w.wrapper.get('[aria-label="Прямая ссылка на аудиопоток"]');
  await stream.setValue("https://radio.example/live");
  assert.equal(greyed(w), true);
  await w.wrapper.get('[aria-label="Название станции"]').setValue("My Radio");
  await stream.setValue("file:///private/music");
  assert.equal(greyed(w), true);
  await stream.setValue("https://radio.example/live");
  assert.equal(greyed(w), false);
  await w.submit();

  const result = await opening;
  assert.deepEqual(result.player.stations.slice(4), [{ name: "My Radio", url: "https://radio.example/live" }]);
  const reopening = openWindow(win.pomodoro, { settings: result });
  const again = await windows.next();
  const savedStations = again.wrapper.get('[aria-label="Станция"]');
  assert.equal(savedStations.element.selectedOptions[0].textContent.trim(), "My Radio");
  await savedStations.setValue("add");
  await again.wrapper.get('[aria-label="Название станции"]').setValue("Incomplete");
  await savedStations.setValue("3");
  assert.equal(greyed(again), false);
  await again.submit();
  const { player } = await reopening;
  assert.equal(player.station, 3);
  assert.deepEqual(player.stations, result.player.stations);
});

test("removing a saved media link selects its neighbor or turns off empty YouTube", async () => {
  const clips = [
    { name: "First", url: "https://youtu.be/CG6DV2tH2SI" },
    { name: "Second", url: "https://youtu.be/4QRlJqDtH3Q" },
    { name: "Third", url: "https://youtu.be/CG6DV2tH2SI?t=138" },
  ];
  const { playerDefaults } = await import("#/widgets/pomodoro/lib/player.js");
  const stations = [...playerDefaults.stations, { name: "Personal", url: "https://radio.example/live" }];
  const settings = { focusMin: 25, breakMin: 5, meditationMin: 10,
    player: { source: "youtube", clips, clip: 1, station: stations.length - 1, stations } };
  const opening = openWindow(win.pomodoro, { settings });
  const w = await windows.next();
  const remove = () => w.wrapper.get('button[aria-label="Удалить из списка"]').trigger("click");
  const selectedClip = () => w.wrapper.get('[aria-label="Название записи"]').element.value;

  await remove();
  assert.equal(selectedClip(), "Third");
  await remove();
  assert.equal(selectedClip(), "First");
  await w.wrapper.get('button[aria-label="Радио"]').trigger("click");
  await remove();
  assert.match(w.wrapper.get('[aria-label="Станция"]').element.selectedOptions[0].textContent,
    /Радио 7/);
  await w.wrapper.get('button[aria-label="YouTube"]').trigger("click");
  await remove();
  assert.equal(w.wrapper.get('button[aria-label="Выкл"]').attributes("aria-pressed"), "true");
  await w.submit();

  const result = await opening;
  assert.deepEqual(result.player.clips, []);
  assert.deepEqual(result.player.stations.map(entry => entry.name),
    ["Groove Salad", "Drone Zone", "Deep Space One", "Радио 7 на семи холмах (Москва)"]);
  assert.equal(result.player.source, "off");
  assert.equal(result.player.station, 3);
  assert.equal(settings.player.clips.length, 3);
  assert.equal(settings.player.stations.length, 5);

  const reopening = openWindow(win.pomodoro, { settings: result });
  const again = await windows.next();
  await again.wrapper.get('button[aria-label="YouTube"]').trigger("click");
  assert.equal(greyed(again), true);
  await again.wrapper.get('[aria-label="Сохранённые ссылки"]').setValue("add");
  await again.wrapper.get('[aria-label="Название записи"]').setValue("Back");
  await again.wrapper.get('[aria-label="Ссылка YouTube"]').setValue(clips[0].url);
  assert.equal(greyed(again), false);
  await again.submit();
  assert.deepEqual((await reopening).player.clips, [{ name: "Back", url: clips[0].url }]);
});

test("the radio list can delete default stations and stay empty across saves", async () => {
  const settings = { focusMin: 25, breakMin: 5, meditationMin: 10,
    player: { source: "radio", station: 1, stations: [
      { name: "Groove Salad", url: "https://ice5.somafm.com/groovesalad-128-mp3" },
      { name: "Drone Zone", url: "https://ice5.somafm.com/dronezone-128-mp3" },
    ] } };
  const opening = openWindow(win.pomodoro, { settings });
  const w = await windows.next();
  const remove = () => w.wrapper.get('button[aria-label="Удалить из списка"]').trigger("click");
  await remove();
  assert.equal(w.wrapper.get('[aria-label="Название станции"]').element.value, "Groove Salad");
  await remove();
  await w.submit();
  const result = await opening;
  assert.deepEqual(result.player.stations, []);
  assert.equal(result.player.source, "off");

  const reopening = openWindow(win.pomodoro, { settings: result });
  const again = await windows.next();
  await again.wrapper.get('button[aria-label="Радио"]').trigger("click");
  assert.equal(greyed(again), true);
  await again.wrapper.get('[aria-label="Станция"]').setValue("add");
  await again.wrapper.get('[aria-label="Название станции"]').setValue("Fresh");
  await again.wrapper.get('[aria-label="Прямая ссылка на аудиопоток"]').setValue("https://radio.example/live");
  await again.submit();
  assert.deepEqual((await reopening).player.stations,
    [{ name: "Fresh", url: "https://radio.example/live" }]);
});

// the commands as Cmd+P runs them: a fake plugin collects them
const commands = async (fixture = vault()) => {
  const list = {}, opened = [];
  const { app } = fixture;

  app.workspace.getLeaf = () => ({ openFile: async f => opened.push(f.path) });
  registerCommands({
    app, loadData: async () => ({}),
    addCommand: c => { list[c.id] = c.callback; },
  });
  return { list, opened };
};

test("the New … commands: their windows, then the new note opened in a tab", async t => {
  const { list, opened } = await commands(await testDatabase(t));

  const read = list["new-read-item"]();
  const item = await windows.next();

  assert.equal(item.component, win.item);
  assert.deepEqual(item.props, { kind: "read", dir: KINDS.read.folder });
  await item.close();
  await read;

  const recipe = list["new-recipe"]();
  const title = await windows.next();

  assert.deepEqual(title.props, {
    title: "✦ New recipe", name: "Title", placeholder: "title", required: true, submit: "Create",
  });
  await title.wrapper.find("input").setValue("Plum pie");
  await title.submit();
  await recipe;

  const journal = list["new-journal"]();
  const pick = await windows.next();

  assert.equal(pick.component, win.journal);
  await inputs(pick)[0].setValue("Energy");
  await pick.submit();
  await journal;
  assert.equal((await readMeasurements()).journals.j1.name, "Energy");
  assert.deepEqual(opened, [`${KINDS.recipe.folder}/Plum pie.md`]);
});

test("Buy reward command: opens its window", async () => {
  const { list } = await commands();
  const running = list["buy-reward"]();
  const w = await windows.next();

  assert.equal(w.component, win.buy);
  await w.close();
  await running;
});
