// All open cards share one timer, one end-of-session alarm and one displayed value.
import { Notice } from "obsidian";
import { Store } from "#/shared/lib/store.js";
import { app, keepAwake } from "#/shared/host/index.js";
import { Timer } from "../timer.js";
import { save } from "../../operation/pomodoro.js";
import { bell, ding } from "../../lib/sound.js";
import { syncMusic } from "../../lib/music.js";

class PomodoroStore extends Store {
  #timer;
  #sessionApp;
  #views = 0;
  #interval;
  #alarm;

  constructor() { super({ state: { display: null } }); }

  get display() { return this.state.display; }

  get settings() { return this.#timer.settings; }

  mountSession(saved, current) {
    if (this.#views++) return;
    if (app !== this.#sessionApp || !this.#timer?.running) {
      this.#timer = new Timer(saved.settings, current);
    }

    this.#sessionApp = app;
    this.#schedule();
    this.#interval = window.setInterval(this.#tick, 1000);
    document.addEventListener("visibilitychange", this.#onVisibilityChange);
    window.addEventListener("focus", this.#tick);
  }

  unmountSession() {
    if (--this.#views) return;
    window.clearInterval(this.#interval);
    window.clearTimeout(this.#alarm);
    document.removeEventListener("visibilitychange", this.#onVisibilityChange);
    window.removeEventListener("focus", this.#tick);
    void keepAwake(false);
  }

  #tick = () => {
    this.state.display = this.#timer.display;
    void keepAwake(this.#timer.running);
    void syncMusic(this.#timer);
  };

  #onVisibilityChange = () => {
    if (!document.hidden) this.#tick();
  };

  #schedule() {
    window.clearTimeout(this.#alarm);
    if (this.#timer.running) this.#alarm = window.setTimeout(this.#finish, this.#timer.remaining);
    this.#tick();
  }

  #finish = async () => {
    const timer = this.#timer, kind = timer.type;
    const minutes = kind === "break" ? 0 : timer.duration / 60_000;

    timer.next();
    if (kind === "meditation") bell();
    else {
      ding(timer.type === "focus" ? 1.0 : 0.8);
      timer.play();
    }

    this.#schedule();
    try {
      await this.#save(minutes, kind);
    } catch (error) {
      console.error(error);
      new Notice("Pomodoro: not saved, the next save will try again");
    }
  };

  #save(minutes = 0, kind = "focus", mini) {
    const { settings, current } = this.#timer;

    return save({ settings, current, mini }, minutes, kind);
  }

  #change(action) {
    action(this.#timer);
    this.#schedule();
    return this.#save();
  }

  play() { return this.#change(timer => timer.running ? timer.pause() : timer.play()); }
  reset() { return this.#change(timer => timer.reset()); }
  skip() { return this.#change(timer => timer.reset(timer.other)); }
  switchMode() {
    return this.#change(timer => timer.reset(timer.type === "meditation" ? "focus" : "meditation"));
  }

  setSettings(settings) {
    return this.#change(timer => {
      timer.settings = settings;
      timer.reset();
    });
  }

  saveMini(mini) { return this.#save(0, "focus", mini); }
}

export const pomodoroStore = new PomodoroStore();
