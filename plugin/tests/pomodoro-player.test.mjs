import "./stubs/dom.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { playerDefaults, Radio, youtubeVideo } from "#/widgets/pomodoro/lib/player.js";

test("saved YouTube links retain both starting positions and accept a shared timestamp", () => {
  assert.deepEqual(playerDefaults.clips.map(c => youtubeVideo(c.url).start), [138, 3259]);
  assert.deepEqual(youtubeVideo("https://youtu.be/4QRlJqDtH3Q?t=54m19s"), { id: "4QRlJqDtH3Q", start: 3259 });
  assert.equal(youtubeVideo("https://example.com/watch?v=CG6DV2tH2SI"), null);
  assert.equal(youtubeVideo("https://youtube.com/playlist?list=123"), null);
});

test("radio shares a connection across ticks, handles station failure and ignores stale events", t => {
  const players = [];
  class AudioStub {
    constructor(url) { this.src = url; players.push(this); }
    play() { return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute() { this.src = ""; }
    load() {}
  }
  const original = globalThis.Audio;
  globalThis.Audio = AudioStub;
  t.after(() => { globalThis.Audio = original; });
  const radio = new Radio(), states = [], notify = state => states.push(state);
  radio.sync("first", .5, notify);
  players[0].onplaying();
  radio.sync("first", 0, notify);
  assert.equal(players.length, 1);
  assert.equal(players[0].volume, 0);
  radio.sync("second", .6, notify);
  assert.equal(players[0].paused, true);
  players[0].onplaying();
  players[1].onerror();
  assert.deepEqual(states, ["loading", "playing", "loading", "error"]);
  radio.stop();
  assert.equal(players[1].src, "");
});
