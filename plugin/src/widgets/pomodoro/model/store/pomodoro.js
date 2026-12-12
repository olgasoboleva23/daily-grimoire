// All open cards share one timer, one end-of-session alarm and one displayed value.
import { t } from "#/shared/i18n/index.js";
import isEqual from "lodash/isEqual.js";
import { Notice } from "obsidian";
import { Store } from "#/shared/lib/store.js";
import { app, keepAwake } from "#/shared/host/index.js";
import { Pomodoro } from "../pomodoro.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { Timer } from "../timer.js";
import { save } from "../../operation/pomodoro.js";
import { bell, ding } from "../../lib/sound.js";
import { MUSIC, syncMusic } from "../../lib/music.js";
import { isMuted } from "#/shared/lib/sounds.js";
import { Radio, playerDefaults, playerSettings, sources } from "../../lib/player.js";

const currentSession = saved => saved.current?.date === todayYmd() ? saved.current : null;

class PomodoroStore extends Store {
  #timer;
  #sessionApp;
  #saved;
  #views = 0;
  #interval;
  #alarm;

  #radio = new Radio();

  constructor() {
    super({ state: { display: null, player: false, playerOn: false, muted: false, status: "idle",
      syncedLayout: null, videoOwner: null, retryVideo: 0, volume: 60,
      preferences: playerDefaults } });
  }

  watch() {
    Pomodoro.watch((saved, event) => {
      const mini = saved.mini ?? true;

      if (event.kind === "fileReplaced") {
        if (this.#views && mini !== (this.#saved?.mini ?? true)) {
          this.state.syncedLayout = { mini };
        }

        if (!isEqual(saved.settings, this.#saved?.settings)
          || !isEqual(saved.current, this.#saved?.current)) {
          if (this.#views) {
            this.#timer = new Timer(saved.settings, currentSession(saved));
            this.#restorePlayer();
            this.#schedule();
          } else this.#timer = null;
        }
      }

      this.#saved = saved;
    }, () => { this.#sessionApp = null; this.#saved = undefined; });
  }

  loadSession = () => {
    const snapshot = () => ({ saved: this.#saved, current: currentSession(this.#saved) });

    // A late subscription queues its initial read on the open connection.
    return this.#saved ? snapshot() : Pomodoro.read(snapshot);
  };

  get mode() {
    if (this.state.player) return "player";
    return this.display?.meditation ? "meditation" : "pomodoro";
  }
  get prefs() { return this.state.preferences; }
  get station() {
    const { station, stations } = this.prefs;

    return stations[station];
  }
  get track() {
    if (this.mode === "meditation") return MUSIC[this.settings.music] || t("widgets.music.silence");
    if (this.prefs.source === "youtube") return this.prefs.clips[this.prefs.clip]?.name;
    return this.prefs.source === "radio" ? this.station?.name : t("widgets.music.none");
  }
  get sourceLabel() { return sources.find(s => s.value === this.prefs.source)?.label; }
  get canStep() {
    const { source, stations, clips } = this.prefs;

    return source === "radio" ? stations.length > 1 : source === "youtube" && clips.length > 1;
  }
  get showVideo() {
    return this.prefs.source === "youtube" && this.mode !== "meditation";
  }

  get wantsMusic() {
    if (this.state.player) return this.state.playerOn;
    return !!this.display?.running && this.#timer?.type === "focus";
  }
  #syncPlayer() {
    const { source, volume } = this.prefs;
    const silent = this.state.muted || isMuted();
    this.state.volume = silent ? 0 : volume;
    const radio = source === "radio" && this.wantsMusic ? this.station?.url : null;

    if (!radio && source !== "youtube") this.state.status = "idle";
    this.#radio.sync(radio, silent ? 0 : volume / 100, status => { this.state.status = status; });
  }

  toggleMute() { this.state.muted = !this.state.muted; this.#tick(); }

  retry() {
    if (this.prefs.source === "youtube") this.state.retryVideo++;
    else { this.#radio.stop(); this.#syncPlayer(); }
  }
  step(dir) {
    if (!this.canStep) return;
    const radio = this.prefs.source === "radio";
    const key = radio ? "station" : "clip";
    const { stations, clips } = this.prefs;
    const count = radio ? stations.length : clips.length;
    const player = { ...this.prefs, [key]: (this.prefs[key] + dir + count) % count };

    return this.setSettings({ ...this.settings, player });
  }

  chooseMode(mode) {
    if (mode === this.mode) return;
    return this.#change(timer => {
      timer.pause();
      if (mode === "meditation") timer.reset("meditation");
      else if (timer.type === "meditation") timer.reset("focus");
      this.state.player = mode === "player";
      this.state.playerOn = false;
    });
  }

  get display() { return this.state.display; }

  get settings() { return this.#timer.settings; }

  mountSession(saved, current) {
    if (this.#views++) return;
    if (app !== this.#sessionApp || !this.#timer?.running) {
      this.#timer = new Timer(saved.settings, current);
    }

    this.#restorePlayer();
    this.#sessionApp = app;
    this.#schedule();
    this.#interval = window.setInterval(this.#tick, 1000);
    document.addEventListener("visibilitychange", this.#onVisibilityChange);
    window.addEventListener("focus", this.#tick);
  }

  #restorePlayer() {
    const settings = this.#timer.settings;
    const player = playerSettings(settings.player);

    this.state.preferences = player;
    if (settings.player) settings.player = player;
    this.state.player = this.state.playerOn = false;
  }

  unmountSession() {
    if (--this.#views) return;
    window.clearInterval(this.#interval);
    window.clearTimeout(this.#alarm);
    document.removeEventListener("visibilitychange", this.#onVisibilityChange);
    window.removeEventListener("focus", this.#tick);
    this.state.playerOn = false;
    this.#radio.stop();
    void syncMusic(this.#timer, true);
    this.state.status = "idle";
    void keepAwake(false);
  }

  #tick = () => {
    this.state.display = this.#timer.display;
    void keepAwake(this.#timer.running);
    void syncMusic(this.#timer, this.state.muted);
    this.#syncPlayer();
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
      new Notice(t("widgets.timer.saveFailed"));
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

  play() {
    if (this.state.player) {
      this.state.playerOn = !this.state.playerOn;
      this.#tick();
      return;
    }

    return this.#change(timer => timer.running ? timer.pause() : timer.play());
  }
  reset() { return this.#change(timer => timer.reset()); }
  skip() { return this.#change(timer => timer.reset(timer.other)); }

  setSettings(settings) {
    return this.#change(timer => {
      const lengthsChanged = ["focusMin", "breakMin", "meditationMin"]
        .some(key => settings[key] !== timer.settings[key]);
      const player = playerSettings(settings.player);

      this.state.preferences = player;
      timer.settings = { ...settings, player };
      if (this.prefs.source === "off") this.state.playerOn = false;
      if (lengthsChanged) timer.reset();
    });
  }

  saveMini(mini) { return this.#save(0, "focus", mini); }
}

const pomodoroStore = new PomodoroStore();
pomodoroStore.watch();

export const usePomodoroStore = () => pomodoroStore;
