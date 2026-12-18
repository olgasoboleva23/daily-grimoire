import "./stubs/dom.mjs";
import { test, before, beforeEach, after, mock } from "node:test";
import assert from "node:assert/strict";
import * as sass from "sass";
import { testDatabase } from "./stubs/database.mjs";
import { DATABASE } from "#/shared/config/paths.js";
import { database } from "#/shared/db/connection.js";
import { Pomodoro } from "#/widgets/pomodoro/model/pomodoro.js";

let mount, nextTick, PomodoroTimer;
const NOW = 1_800_000_000_000;
before(async () => {
  mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: NOW });
  window.moment = () => ({ format: () => "2027-01-15" });
  ({ mount } = await import("@vue/test-utils"));
  ({ nextTick } = await import("vue"));
  PomodoroTimer = (await import("#/widgets/pomodoro/index.js")).PomodoroTimer;
});
after(() => mock.timers.reset());
let fixture;
beforeEach(async t => { fixture = await testDatabase(t); });

// Start with the settings provided by the loader and read saved values from SQLite.
const draw = (saved = { settings: { focusMin: 25, breakMin: 5 } }) => {
  const json = () => Pomodoro.all();
  return { w: mount(PomodoroTimer, { props: { state: { data: { saved, current: null } } } }), json };
};
// a save done: the queue's turn, the read, the write (setImmediate isn't mocked: every microtask runs)
const saved = () => new Promise(r => setImmediate(r));

test("two timer cards start from the same saved session after a scoped write", async t => {
  const { usePomodoroStore } = await import("#/widgets/pomodoro/model/store/pomodoro.js");
  const pomodoroStore = usePomodoroStore();
  const reads = t.mock.method(Pomodoro, "all");
  await Pomodoro.transaction(() => Pomodoro.patch({ mini: false }));
  const [first, second] = await Promise.all([pomodoroStore.loadSession(), pomodoroStore.loadSession()]);

  assert.equal(first.saved.mini, false);
  assert.equal(first.saved, second.saved);
  assert.equal(reads.mock.callCount(), 1);
});

test("▶ runs the clock, a second later the time moves; ⏸ stops it; ↺ starts over; each is saved", async () => {
  const { w, json } = draw();
  await nextTick();
  assert.equal(w.find(".ui-pomodoro__time").text(), "25:00");
  await w.find(".ui-pomodoro__btn--play").trigger("click");
  mock.timers.tick(61_000); await nextTick();
  assert.equal(w.find(".ui-pomodoro__time").text(), "23:59");
  await w.find(".ui-pomodoro__btn--play").trigger("click"); await saved();   // pause
  assert.equal((await json()).current.elapsed, 61_000);
  mock.timers.tick(10_000); await nextTick();
  assert.equal(w.find(".ui-pomodoro__time").text(), "23:59");
  await w.find(".ui-pomodoro__btn--reset").trigger("click"); await nextTick(); await saved();
  assert.equal(w.find(".ui-pomodoro__time").text(), "25:00");
  assert.equal((await json()).current.elapsed, 0);
  w.unmount();
});

test("sync restores the changed timer and layout, while a replacement with the same timer keeps it running", async () => {
  const remote = { settings: { focusMin: 34 }, mini: false,
    current: { date: "2027-01-15", sessionType: "focus", elapsed: 60000, sessions: 2 } };
  await Pomodoro.transaction(() => Pomodoro.patch(remote));
  const remoteImage = fixture.image();
  const { w } = draw();
  try {
    await w.find(".ui-pomodoro__btn--play").trigger("click"); await saved();
    await Pomodoro.transaction(() => Pomodoro.patch({ mini: true }));
    const current = (await Pomodoro.all()).current;
    await Pomodoro.transaction(() => Pomodoro.patch({
      current: Object.fromEntries(Object.entries(current).reverse()),
    }), "fixture");
    const running = fixture.image();
    await Pomodoro.transaction(() => Pomodoro.patch({ other: 1 }), "fixture");
    fixture.files[DATABASE] = running;
    await database.refresh();
    mock.timers.tick(2000); await nextTick();
    assert.equal(w.find(".ui-pomodoro__time").text(), "24:58");

    fixture.files[DATABASE] = remoteImage;
    await database.refresh(); await nextTick();
    assert.equal(w.find(".ui-pomodoro__time").text(), "33:00");
    assert.equal(w.find(".ui-pomodoro__session").text(), "Session 3");
    assert.equal(w.classes("ui-pomodoro--mini"), false);
  } finally { w.unmount(); }
});

test("the small row opens into the ring (saved in SQLite); a finished focus counts its minutes", async () => {
  const { w, json } = draw();
  await nextTick();
  assert.ok(w.classes().includes("ui-pomodoro--mini"));
  await w.find(".ui-pomodoro__mini-time").trigger("click"); await nextTick();
  assert.ok(!w.classes().includes("ui-pomodoro--mini")); await saved();
  assert.equal((await json()).mini, false);
  await w.find(".ui-pomodoro__mini-play").trigger("click");
  mock.timers.tick(25 * 60_000); await nextTick(); await nextTick(); await saved();
  assert.equal(w.find(".ui-pomodoro__mode-text").text(), "Break");
  assert.deepEqual([(await json()).stats.sessions, (await json()).stats.minutes], [1, 25]);
  w.unmount();
});

test("a running session keeps the screen awake: ▶ asks for the wake lock, ⏸ lets it go, so does closing", async () => {
  const locks = [];
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: { request: async type => { const l = { type, released: false, release: async () => { l.released = true; } }; locks.push(l); return l; } },
  });
  const { w } = draw();
  await nextTick();
  assert.equal(locks.length, 0);   // stopped: nothing asked
  await w.find(".ui-pomodoro__btn--play").trigger("click"); await saved();
  assert.deepEqual(locks.map(l => [l.type, l.released]), [["screen", false]]);
  mock.timers.tick(3_000); await saved();
  assert.equal(locks.length, 1);   // asked once, not every second
  await w.find(".ui-pomodoro__btn--play").trigger("click"); await saved();   // pause
  assert.equal(locks[0].released, true);
  await w.find(".ui-pomodoro__btn--play").trigger("click"); await saved();
  assert.deepEqual([locks.length, locks[1].released], [2, false]);
  // the system let it go (the window hidden): asked again once the clock ticks with the window back
  locks[1].released = true;
  mock.timers.tick(1_000); await saved();
  assert.deepEqual([locks.length, locks[2].released], [3, false]);
  w.unmount(); await saved();
  assert.equal(locks[2].released, true);
  delete navigator.wakeLock;
});

test("Winx shows the meditation duration and settings in full-strength text color", async t => {
  const src = new URL("../src/", import.meta.url).pathname;
  const style = document.head.appendChild(document.createElement("style"));
  const tab = document.body.appendChild(document.createElement("div"));
  tab.className = "ui-view";
  tab.dataset.theme = "winx";
  tab.style.setProperty("--ui-text", "#4a1f4a");
  style.textContent = sass.compileString('@use "context" with ($shadow: true); @use "widgets/pomodoro/ui";',
    { loadPaths: [src, src + "shared/styles"], quietDeps: true }).css;
  const { w } = draw({ mini: false });
  tab.append(w.element);
  t.after(() => { w.unmount(); tab.remove(); style.remove(); });
  await w.get('button[aria-label="Meditation"]').trigger("click");
  await saved();
  const duration = w.get(".ui-pomodoro__settings-info");
  assert.equal(duration.text(), "10m");
  assert.equal(getComputedStyle(duration.element).color, "#4a1f4a");
  assert.equal(getComputedStyle(duration.element).opacity, "1");
  for (const gear of w.findAll(".ui-pomodoro__gear")) {
    assert.equal(getComputedStyle(gear.element).opacity, "1");
    assert.equal(getComputedStyle(gear.get("svg").element).fill, "#4a1f4a");
  }
});

test("🧘 switches to meditation: its own clock, no stars; at its end a bell, the clock stops, its minutes counted apart", async () => {
  const { w, json } = draw();
  await nextTick();
  await w.find('button[aria-label="Meditation"]').trigger("click"); await nextTick(); await saved();
  assert.deepEqual([w.find(".ui-pomodoro__time").text(), w.find(".ui-pomodoro__mode-text").text()], ["10:00", "Meditation"]);
  assert.equal(w.find(".ui-pomodoro__settings-info").text(), "10m");
  assert.ok(!w.find(".ui-pomodoro__stars").exists());
  assert.equal((await json()).current.sessionType, "meditation");
  await w.find(".ui-pomodoro__btn--play").trigger("click");
  mock.timers.tick(10 * 60_000); await nextTick(); await nextTick(); await saved();
  assert.equal(w.find(".ui-pomodoro__time").text(), "10:00");
  assert.equal(w.find(".ui-pomodoro__btn--play").html().includes("M8 5v14"), true);   // ▶: stopped
  assert.deepEqual((await json()).stats.meditation, { sessions: 1, minutes: 10 });
  assert.equal((await json()).stats.sessions, 0);
  // back to the pomodoro
  await w.find('button[aria-label="Pomodoro"]').trigger("click"); await nextTick();
  assert.deepEqual([w.find(".ui-pomodoro__time").text(), w.find(".ui-pomodoro__mode-text").text()], ["25:00", "Focus"]);
  w.unmount();
});

test("closed while the wake lock was still being asked for: the lock that comes is let go at once", async () => {
  const { keepAwake } = await import("#/shared/host/index.js");
  let give;
  const lock = { released: false, release: async () => { lock.released = true; } };

  Object.defineProperty(navigator, "wakeLock", {
    configurable: true, value: { request: () => new Promise(r => { give = () => r(lock); }) },
  });
  const asked = keepAwake(true);

  await keepAwake(false);
  give(); await asked;
  assert.equal(lock.released, true);
  delete navigator.wakeLock;
});

test("unmounted: the clock stops ticking (no more timers)", async () => {
  const { w } = draw();
  await w.find(".ui-pomodoro__btn--play").trigger("click");
  const spy = mock.method(window, "clearInterval");
  w.unmount();
  assert.equal(spy.mock.callCount(), 1);
  spy.mock.restore();
  await saved();
});

test("a save that fails: a finished session says its minutes weren't saved; a click's goes to the app", async () => {
  const { Notice } = await import("obsidian");
  const quiet = mock.method(console, "error", () => {});
  const errors = [];
  const { io } = fixture;
  const w = mount(PomodoroTimer, {
    props: { state: { data: { saved: { settings: { focusMin: 25, breakMin: 5 } }, current: null } } },
    global: { config: { errorHandler: e => errors.push(e) } },
  });
  io.failing = 3;   // the ⇄ click's save, ▶'s, the finished session's
  await w.find(".ui-pomodoro__mini-time").trigger("click");
  await nextTick(); await saved(); await nextTick();
  assert.equal(errors.length, 1);
  Notice.last = null;
  await w.find(".ui-pomodoro__mini-play").trigger("click");
  mock.timers.tick(25 * 60_000); await nextTick(); await nextTick(); await saved();
  assert.match(String(Notice.last), /not saved/);
  quiet.mock.restore();
  w.unmount();
});

test("two pomodoros at once (two tabs): a finished focus counts once; one closed, the other runs on", async () => {
  const { w, json } = draw();
  await w.find(".ui-pomodoro__mini-play").trigger("click"); await saved();
  // counted from here (a test before left minutes unsaved: this first save wrote them)
  const { sessions, minutes } = (await json()).stats, counted = async () => {
    const { stats } = (await json());
    return [stats.sessions - sessions, stats.minutes - minutes];
  };
  const props = { state: { data: { saved: (await json()), current: (await json()).current } } };
  const other = mount(PomodoroTimer, { props });   // the second tab: picks up the running focus
  mock.timers.tick(25 * 60_000); await nextTick(); await nextTick(); await saved();
  assert.deepEqual(await counted(), [1, 25]);
  assert.equal(other.find(".ui-pomodoro__mode-text").text(), "Break");   // follows the first
  w.unmount();
  mock.timers.tick(5 * 60_000); await saved();   // the break ends: the next focus
  mock.timers.tick(25 * 60_000); await saved();
  assert.deepEqual(await counted(), [2, 50]);
  other.unmount();
});

test("two pomodoros at once: ⏸, ↺, ⏭ and ▶ in one show in the other at once; nothing counted twice", async () => {
  const { w, json } = draw();
  const props = { state: { data: { saved: { settings: { focusMin: 25, breakMin: 5 } }, current: null } } };
  const other = mount(PomodoroTimer, { props });
  await w.find(".ui-pomodoro__mini-time").trigger("click"); await saved();
  assert.deepEqual([w, other].map(card => card.classes("ui-pomodoro--mini")), [false, true]);
  assert.equal((await json()).mini, false);
  const time = x => x.find(".ui-pomodoro__time").text();
  const paused = x => x.find(".ui-pomodoro__btn--play").html().includes("M8 5v14");   // ▶ shown
  await w.find(".ui-pomodoro__btn--play").trigger("click"); await nextTick(); await saved();
  const { sessions, minutes } = (await json()).stats;
  assert.equal(paused(other), false);   // ▶ in one: the other runs
  mock.timers.tick(61_000); await nextTick();
  assert.equal(time(other), "23:59");
  await w.find(".ui-pomodoro__btn--play").trigger("click"); await nextTick(); await saved();   // ⏸
  assert.equal(paused(other), true);
  mock.timers.tick(10_000); await nextTick();
  assert.equal(time(other), "23:59");
  await w.find(".ui-pomodoro__btn--reset").trigger("click"); await nextTick(); await saved();
  assert.equal(time(other), "25:00");
  await w.find(".ui-pomodoro__btn--skip").trigger("click"); await nextTick(); await saved();
  assert.deepEqual([time(other), other.find(".ui-pomodoro__mode-text").text()], ["5:00", "Break"]);
  await other.find(".ui-pomodoro__btn--skip").trigger("click"); await nextTick(); await saved();
  // ▶ in the second: the first runs too, and the focus ends once in both
  await other.find(".ui-pomodoro__btn--play").trigger("click"); await nextTick(); await saved();
  assert.equal(paused(w), false);
  mock.timers.tick(25 * 60_000); await nextTick(); await nextTick(); await saved();
  assert.deepEqual([(await json()).stats.sessions - sessions, (await json()).stats.minutes - minutes], [1, 25]);
  assert.deepEqual([w, other].map(x => x.find(".ui-pomodoro__session").text()), ["Session 2", "Session 2"]);
  w.unmount(); other.unmount();
});


test("reopening the last closed view resumes the same live session", async () => {
  const { w, json } = draw();
  await w.find(".ui-pomodoro__btn--play").trigger("click"); await saved();
  w.unmount();
  mock.timers.tick(60_000);
  const other = mount(PomodoroTimer,
    { props: { state: { data: { saved: (await json()), current: (await json()).current } } } });
  await nextTick();
  assert.equal(other.find(".ui-pomodoro__time").text(), "24:00");
  other.unmount();
});

test("⚙ opens Pomodoro & Meditation with the settings; Save resets the clock to the new lengths",
  async () => {
    const { testWindows } = await import("./stubs/windows.mjs");
    const windows = testWindows();
    const { w, json } = draw();
    const gear = () => w.findAll("button.ui-pomodoro__gear")
      .find(b => !b.classes("ui-pomodoro__mode-switch"));

    try {
      await nextTick();
      await gear().trigger("click");
      const no = await windows.next();

      assert.deepEqual(no.props, { settings: { focusMin: 25, breakMin: 5, meditationMin: 10 } });
      void no.close(); await saved();   // closed: nothing (close's own wait is a mocked timer)
      assert.deepEqual((await json()).settings, undefined);
      await gear().trigger("click");
      const lengths = await windows.next();
      const [focus, , meditation] = lengths.wrapper.findAll("input");
      const submit = lengths.wrapper.find(".ui-window__submit");

      await focus.setValue("30");
      await meditation.setValue("");
      assert.equal(submit.element.disabled, true);   // a length missing
      await meditation.setValue("12");
      await lengths.wrapper.findAll(".ui-field-choice").at(-1).trigger("click");   // Harp
      await submit.trigger("click"); await saved(); await nextTick(); await saved();
      assert.deepEqual((await json()).settings,
        { focusMin: 30, breakMin: 5, meditationMin: 12, music: "harp",
          player: (await import("#/widgets/pomodoro/lib/player.js")).playerDefaults });
      assert.equal(w.find(".ui-pomodoro__time").text(), "30:00");
    } finally { w.unmount(); windows.restore(); }
  });

test("desktop player and focus share the same station across tabs; break stops the connection", async t => {
  const streams = [];
  class AudioStub {
    constructor(url) { this.url = url; streams.push(this); }
    play() { return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute() {}
    load() {}
  }
  const original = globalThis.Audio;
  globalThis.Audio = AudioStub;
  t.after(() => { globalThis.Audio = original; });
  const custom = { name: "Night radio", url: "https://radio.example/night" };
  const { playerDefaults } = await import("#/widgets/pomodoro/lib/player.js");
  const stations = [...playerDefaults.stations, custom];
  const { w, json } = draw({ settings: { player: { station: stations.length - 1, stations } } });
  (await import("#/shared/host/index.js")).app.saveLocalStorage("ui-mute", null);
  const other = mount(PomodoroTimer, { props: w.props() });
  t.after(() => { w.unmount(); other.unmount(); });
  await w.find('button[aria-label="Player"]').trigger("click");
  await other.find(".ui-pomodoro__mini-play").trigger("click");
  assert.equal(streams.length, 1);
  assert.equal(streams[0].url, custom.url);
  assert.equal(streams[0].volume, 0.6);
  await w.find('button[aria-label="Next track"]').trigger("click");
  await saved();
  assert.deepEqual((await json()).settings.player.stations[4], custom);
  assert.equal(other.find(".ui-pomodoro__mini-time").text(), "Groove Salad");
  await w.find('button[aria-label="Mute"]').trigger("click");
  assert.equal(streams[1].volume, 0);
  await w.find('button[aria-label="Previous track"]').trigger("click");
  assert.equal(streams[1].paused, true);
  assert.equal(streams[2].url, streams[0].url);
  assert.equal(streams[2].volume, 0);
  await w.find('button[aria-label="Pomodoro"]').trigger("click");
  assert.equal(streams[2].paused, true);
  await w.find(".ui-pomodoro__mini-play").trigger("click");
  assert.equal(streams[3].volume, 0);
  mock.timers.tick(25 * 60_000);
  await saved();
  assert.equal(streams[3].paused, true);
  assert.equal(other.find(".ui-pomodoro__mode-text").text(), "Break");
  await w.find('button[aria-label="Unmute"]').trigger("click");
});

test("YouTube follows the timer only in a visible card and hands off at the same timestamp", async t => {
  const observers = [];
  class Visibility {
    constructor(notify) { this.notify = notify; observers.push(this); }
    observe() {}
    disconnect() {}
    show(ratio) { this.notify([{ intersectionRatio: ratio, boundingClientRect: { width: 330 } }]); }
  }
  const original = window.IntersectionObserver;
  window.IntersectionObserver = Visibility;
  t.after(() => { window.IntersectionObserver = original; });
  const { playerDefaults } = await import("#/widgets/pomodoro/lib/player.js");
  const { w } = draw({ settings: { player: { ...playerDefaults, source: "youtube" } } });
  const other = mount(PomodoroTimer, { props: w.props() });
  t.after(() => { w.unmount(); other.unmount(); });
  observers.forEach(o => o.show(1));
  await nextTick();
  const frame = w.get("iframe").element;
  assert.equal(new URL(frame.src).searchParams.get("start"), "138");
  assert.equal(other.find("iframe").exists(), false);
  const commands = [];
  const guest = { postMessage: message => commands.push(JSON.parse(message)) };
  Object.defineProperty(frame, "contentWindow", { configurable: true, value: guest });
  const videoEvent = (event, info) => window.dispatchEvent(new MessageEvent("message", {
    source: frame.contentWindow, origin: "https://www.youtube.com", data: JSON.stringify({ event, info }),
  }));
  videoEvent("onReady");
  await w.get(".ui-pomodoro__mini-play").trigger("click");
  assert.ok(commands.some(c => c.func === "playVideo"));
  await w.get(".ui-pomodoro__mini-play").trigger("click");
  assert.equal(commands.at(-1).func, "pauseVideo");
  videoEvent("infoDelivery", { currentTime: 155.2 });
  observers[0].show(0);
  await nextTick();
  assert.equal(w.find("iframe").exists(), false);
  assert.equal(new URL(other.get("iframe").element.src).searchParams.get("start"), "155");
  await saved();
});

test("Mac Pomodoro Play opens YouTube and minimizes once the video is playing", async t => {
  const { Platform } = await import("obsidian");
  const { playerDefaults } = await import("#/widgets/pomodoro/lib/player.js");
  const { panelOrigin } = await import("#/widgets/pomodoro/lib/youtubePanel.js");
  const { usePomodoroStore } = await import("#/widgets/pomodoro/model/store/pomodoro.js");
  const pomodoroStore = usePomodoroStore();
  const original = { mac: Platform.isMacOS, desktop: Platform.isDesktopApp,
    require: window.require };
  let native;
  const messages = [];
  const commands = [];
  window.require = () => ({ remote: { BrowserWindow: class {
    constructor(options) { native = this; this.options = options; }
    setVisibleOnAllWorkspaces() {}
    setAlwaysOnTop() {}
    isDestroyed() { return !!this.destroyed; }
    destroy() { this.destroyed = true; }
    async loadURL(url, options) { this.base = options.baseURLForDataURL; this.url = url; }
    showInactive() { this.shown = true; }
    minimize() { this.minimizations = (this.minimizations ?? 0) + 1; }
    webContents = { executeJavaScript: async code => {
      if (code === "window.takeMessages()") return messages.splice(0);
      commands.push(code);
    } };
  } } });
  Platform.isMacOS = Platform.isDesktopApp = true;
  const { w } = draw({ settings: { player: { ...playerDefaults, source: "youtube" } } });
  t.after(() => {
    w.unmount();
    Object.assign(Platform, { isMacOS: original.mac, isDesktopApp: original.desktop });
    window.require = original.require;
    pomodoroStore.videoPosition = null;
  });
  assert.equal(native, undefined);
  const play = () => w.get(".ui-pomodoro__mini-play").trigger("click");
  await play(); await saved();
  assert.equal(native.options.type, "panel");
  assert.equal(native.base, panelOrigin + "/");
  assert.equal(native.shown, true);
  const deliver = async (...events) => {
    messages.push(...events.map(event => JSON.stringify(event)));
    mock.timers.tick(350); await saved();
  };
  await deliver({ event: "onReady" }, { event: "onStateChange", info: 3 });
  assert.ok(commands.some(c => c.includes("playVideo")));
  assert.equal(native.minimizations, undefined);
  await deliver({ event: "onStateChange", info: 1 },
    { event: "infoDelivery", info: { currentTime: 201 } });
  assert.equal(native.minimizations, 1);
  await play(); await saved();
  assert.ok(commands.at(-1).includes("pauseVideo"));
  await play(); await deliver({ event: "onStateChange", info: 1 });
  assert.equal(native.minimizations, 1);
  await play(); await saved();
  const previous = native;
  native.destroy();
  mock.timers.tick(350); await saved();
  await play(); await saved();
  assert.notEqual(native, previous);
  assert.match(decodeURIComponent(native.url), /start=201/);
});
