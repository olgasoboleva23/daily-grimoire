// A sandboxed macOS panel. Only the official embed receives commands from the timer.
import { t } from "#/shared/i18n/index.js";

const ELECTRON = "electron";

export const panelOrigin = "https://md.obsidian.daily-grimoire";

export class YoutubePanel {
  #minimizedAfterStart = false;

  constructor(win, receive, closed) {
    const { BrowserWindow } = win.require(ELECTRON).remote;
    this.native = new BrowserWindow({
      type: "panel", title: t("widgets.timer.youtubeTitle"), width: 420, height: 272,
      minWidth: 280, minHeight: 240, show: false, fullscreenable: false, skipTaskbar: true,
      backgroundColor: "#161616",
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    this.win = win;
    this.receive = receive;
    this.closed = closed;
    this.generation = 0;
    try {
      this.native.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true, skipTransformProcessType: true,
      });
      this.native.setAlwaysOnTop(true, "floating");
      this.timer = win.setInterval(() => this.poll(), 350);
    } catch (error) {
      this.close();
      throw error;
    }
  }

  async load(src) {
    const generation = ++this.generation;
    this.loaded = false;
    const html = `<!doctype html><html lang="ru"><meta charset="utf-8">
      <title>Pomodoro · YouTube</title>
      <meta name="referrer" content="strict-origin">
      <style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}
      body{background:#161616}</style>
      <iframe title="YouTube" sandbox="allow-scripts allow-same-origin allow-presentation"
        allow="autoplay; encrypted-media" src="${src.replaceAll("&", "&amp;")}"></iframe>
      <script>
        const messages = [], youtube = "https://www.youtube.com";
        addEventListener("message", e => {
          if (e.origin !== youtube || e.source !== frames[0] || typeof e.data !== "string") return;
          if (messages.length >= 128) messages.shift();
          messages.push(e.data);
        });
        window.takeMessages = () => messages.splice(0);
        window.toPlayer = message => frames[0].postMessage(message, youtube);
      </script></html>`;

    try {
      await this.native.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html),
        { baseURLForDataURL: panelOrigin + "/" });
      if (generation !== this.generation) return false;
      this.loaded = true;
      this.native.showInactive();
      return true;
    } catch (error) {
      if (generation === this.generation) this.closed(error);
      return false;
    }
  }

  async send(message) {
    if (!this.loaded) return;
    const generation = this.generation;

    try {
      await this.native.webContents.executeJavaScript(
        `window.toPlayer(${JSON.stringify(JSON.stringify(message))})`);
    } catch (error) {
      if (generation === this.generation) this.closed(error);
    }
  }

  async poll() {
    if (this.reading) return;
    const generation = this.generation;

    try {
      if (this.native.isDestroyed()) return this.closed();
      if (!this.loaded) return;
      this.reading = true;
      const messages = await this.native.webContents.executeJavaScript("window.takeMessages()");

      if (generation === this.generation) messages.forEach(this.receive);
    } catch (error) {
      if (generation === this.generation) this.closed(error);
    } finally { this.reading = false; }
  }

  minimizeAfterStart() {
    if (this.#minimizedAfterStart) return;
    this.native.minimize();
    this.#minimizedAfterStart = true;
  }

  close() {
    this.generation++;
    this.loaded = false;
    this.win.clearInterval(this.timer);
    if (!this.native.isDestroyed()) this.native.destroy();
  }
}
