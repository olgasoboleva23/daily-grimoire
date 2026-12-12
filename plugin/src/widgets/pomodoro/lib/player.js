import { t } from "#/shared/i18n/index.js";

const defaultStations = [
  { name: "Groove Salad", url: "https://ice5.somafm.com/groovesalad-128-mp3" },
  { name: "Drone Zone", url: "https://ice5.somafm.com/dronezone-128-mp3" },
  { name: "Deep Space One", url: "https://ice5.somafm.com/deepspaceone-128-mp3" },
  { name: "Радио 7 на семи холмах (Москва)", url: "https://radio7server.streamr.ru:8040/radio7256.mp3" },
];

export const modes = [
  { value: "pomodoro", icon: "🍅", label: t("widgets.timer.pomodoro") },
  { value: "meditation", icon: "🧘", label: t("widgets.timer.meditation") },
  { value: "player", icon: "🎧", label: t("widgets.timer.player") },
];

export const sources = [
  { value: "radio", label: t("widgets.timer.radio") }, { value: "youtube", label: "YouTube" },
  { value: "off", label: t("widgets.timer.off") },
];

export const playerDefaults = {
  source: "radio", station: 0, volume: 60, clip: 0,
  stations: defaultStations,
  clips: [
    { name: t("widgets.music.trackFrom", { time: "2:18" }), url: "https://www.youtube.com/watch?v=CG6DV2tH2SI&t=138s" },
    { name: t("widgets.music.trackFrom", { time: "54:19" }), url: "https://www.youtube.com/watch?v=4QRlJqDtH3Q&t=3259s" },
  ],
};

export const playerSettings = saved => ({ ...playerDefaults, ...saved });

export function isStreamUrl(value) {
  try { return ["https:", "http:"].includes(new URL(value).protocol); } catch { return false; }
}

export function youtubeVideo(value) {
  let url;

  try { url = new URL(value); } catch { return null; }

  if (!["https:", "http:"].includes(url.protocol)) return null;
  const parts = url.pathname.split("/");
  let id;

  const hosts = ["www.youtube.com", "youtube.com", "m.youtube.com", "music.youtube.com"];

  if (url.hostname === "youtu.be") id = parts[1];
  else if (hosts.includes(url.hostname)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (["shorts", "embed", "live"].includes(parts[1])) id = parts[2];
  }

  if (!/^[\w-]{11}$/.test(id ?? "")) return null;
  const time = url.searchParams.get("t") ?? url.searchParams.get("start")
    ?? url.hash.slice(1).replace(/^t=/, "");
  const hms = time.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  const start = /^\d+$/.test(time) ? Number(time)
    : hms ? Number(hms[1] || 0) * 3600 + Number(hms[2] || 0) * 60 + Number(hms[3] || 0) : 0;

  return { id, start };
}

// A single live connection across all cards. Late events from a discarded station are ignored.
export class Radio {
  #audio;
  #url;
  #timeout;

  sync(url, volume, status) {
    if (url === this.#url) {
      if (this.#audio) {
        this.#audio.volume = volume;
        this.#audio.muted = volume === 0;
      }

      return;
    }

    this.stop();
    if (!url) return;
    this.#url = url;
    const audio = new Audio(url);
    this.#audio = audio;
    audio.volume = volume;
    audio.muted = volume === 0;
    const notify = state => {
      if (this.#audio !== audio) return;
      window.clearTimeout(this.#timeout);
      if (state === "loading") this.#timeout = window.setTimeout(() => notify("error"), 15000);
      status(state);
    };

    audio.onplaying = () => notify("playing");
    audio.onwaiting = () => notify("loading");
    audio.onerror = audio.onended = () => notify("error");
    notify("loading");
    Promise.resolve(audio.play()).catch(() => notify("error"));
  }

  stop() {
    const audio = this.#audio;
    this.#audio = this.#url = undefined;
    window.clearTimeout(this.#timeout);
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
}
