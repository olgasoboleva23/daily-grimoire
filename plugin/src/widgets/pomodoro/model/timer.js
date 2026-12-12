// @ts-check
// The pomodoro's clock, without markup (tested by tests/pomodoro.test.mjs). `now` is the clock
// (Date.now; a test's own).
import { t } from "#/shared/i18n/index.js";
import { todayYmd } from "#/shared/lib/dates.js";

/** @typedef {"focus" | "break" | "meditation"} SessionType */
/** @typedef {{ focusMin: number, breakMin: number, meditationMin: number, music?: string | null,
 * player?: typeof import("../lib/player.js").playerDefaults }}
 *  PomodoroSettings */
/** @typedef {{ sessionType: SessionType, elapsed: number, sessions: number, date: string,
 *  savedAt: number }} PomodoroCurrent */
/** @typedef {{ sessions: number, minutes: number }} PomodoroTally */
/** @typedef {PomodoroTally & { date: string, meditation?: PomodoroTally }} PomodoroStats */
/** The saved timer preferences and session (every key may be missing).
 *  @typedef {{ settings?: Partial<PomodoroSettings>, current?: PomodoroCurrent | null,
 *  mini?: boolean, stats?: PomodoroStats }} PomodoroData */

/** @type {PomodoroSettings} */
const DEFAULTS = { focusMin: 25, breakMin: 5, meditationMin: 10 };
/** @type {Record<SessionType, "focusMin" | "breakMin" | "meditationMin">} */
const LENGTH = { focus: "focusMin", break: "breakMin", meditation: "meditationMin" };

const MODE_LABEL = {
  focus: t("widgets.timer.focus"),
  break: t("widgets.timer.break"),
  meditation: t("widgets.timer.meditation"),
};

// focus or break and its time: a stopped session counts `elapsed` (ms), a running one also the time
// since `start`
export class Timer {
  /**
   * @param {Partial<PomodoroSettings> | undefined} settings
   * @param {Partial<PomodoroCurrent> | null | undefined} current
   * @param {() => number} now
   */
  constructor(settings, current, now = Date.now) {
    this.now      = now;
    this.settings = { ...DEFAULTS, ...settings };
    this.type     = current?.sessionType ?? "focus";
    this.sessions = current?.sessions ?? 0;
    this.elapsed  = current?.elapsed ?? 0;
    this.start    = 0;
  }
  get running()   { return this.start > 0; }
  get duration()  { return this.settings[LENGTH[this.type]] * 60_000; }
  get remaining() {
    const now = this.running ? this.now() - this.start : 0;   // the running part since `start`

    return Math.max(0, this.duration - this.elapsed - now);
  }
  // focus ↔ break; a meditation stays one
  get other() {
    /** @type {Partial<Record<SessionType, SessionType>>} */
    const swap = { focus: "break", break: "focus" };

    return swap[this.type] ?? this.type;
  }
  // what's left as m:ss
  get clock() {
    const rem = this.remaining;
    const sec = Math.floor(rem % 60_000 / 1000);

    return `${Math.floor(rem / 60_000)}:${String(sec).padStart(2, "0")}`;
  }
  // stars cycle every 4 sessions, ×N counts the full sets: 4 → 4 stars; 5 → 1 star ×1;
  // 13 → 1 star ×3
  get stars() {
    const sets = this.sessions === 0 ? 0 : Math.floor((this.sessions - 1) / 4);

    return { filled: this.sessions - sets * 4, sets };
  }
  get display() {
    const { filled, sets } = this.stars;
    const { focusMin, breakMin, meditationMin } = this.settings;
    const meditation = this.type === "meditation";

    return {
      time: this.clock,
      p: 1 - this.remaining / this.duration,
      mode: MODE_LABEL[this.type],
      session: meditation ? "" : t("widgets.timer.session", { count: this.sessions + 1 }),
      lengths: meditation
        ? t("widgets.timer.duration", { minutes: meditationMin })
        : t("widgets.timer.focusBreak", { focus: focusMin, pause: breakMin }),
      meditation, running: this.running, filled,
      sets: sets > 0 ? `×${sets}` : "",
    };
  }

  play() {
    if (this.running) return;
    this.start = this.now();
  }
  pause() { if (!this.running) return; this.elapsed += this.now() - this.start; this.stop(); }
  // a session of `type` from zero, stopped
  reset(type = this.type) { this.type = type; this.elapsed = 0; this.stop(); }
  stop()  { this.start = 0; }
  // the session ended: a focus counts, then the other kind from zero (stopped); true when it
  // was a focus. A meditation starts over, stopped, and counts no star
  next() {
    if (this.type === "meditation") {
      this.reset();
      return false;
    }

    const wasFocus = this.type === "focus";

    if (wasFocus) this.sessions++;
    this.reset(this.other);
    return wasFocus;
  }
  get current() {
    return {
      sessionType: this.type,
      elapsed: this.elapsed,
      sessions: this.sessions,
      date: todayYmd(),
      savedAt: this.now(),
    };
  }
}
