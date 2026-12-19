import { t } from "#/shared/i18n/index.js";
import { Platform, Plugin } from "obsidian";
import { ref } from "vue";
import { UI_VIEW, UiView } from "./tab/view.ts";
import { openUi, setApp } from "#/shared/host/index.js";
import { cancelPendingTaskActions } from "#/entities/task/index.js";
import { startDatabase } from "./database.js";
import windowStyles from "./styles/window-shadow.scss";
import { closeWindows, setWindowStyles } from "#/shared/ui/Window/index.ts";
import { registerCommands } from "./commands.ts";
import { useNotify } from "./notify.js";
import { installSounds } from "#/shared/lib/sounds.js";
import { useTheme } from "./theme.js";

// Daily Grimoire: the app tab, the task window and the
// commands, and the styles (styles.css, built from src/app/styles/main.scss and the components'
// index.scss).

export default class UiPlugin extends Plugin {
  async onload() {
    setApp(this.app);
    setWindowStyles(windowStyles);
    this.register(cancelPendingTaskActions);
    this.register(closeWindows);
    await startDatabase(this);
    useTheme(this);
    installSounds(this);
    registerCommands(this);
    // the app tab (its pages: shared/config/pages.js); ✨ and the command go to the one used
    // last, or open it, pinned, on the dashboard
    const syncing = ref(false);

    this.registerView(UI_VIEW, leaf => new UiView(leaf, syncing));
    this.addCommand({ id: "open", name: t("common.actions.open"), callback: () => openUi() });
    this.addRibbonIcon("sparkles", this.manifest.name, () => openUi());
    this.addCommand({   // after a rebuild: load the new main.js without restarting Obsidian
      id: "reload",
      name: t("common.actions.reload"),
      callback: async () => {
        const plugins = (this.app as any).plugins;
        await plugins.disablePlugin(this.manifest.id);
        await plugins.enablePlugin(this.manifest.id);
      },
    });
    // Mobile keeps its indicator even when no Daily Grimoire tab is open.
    const badge = Platform.isMobile ? document.body.createDiv({
      cls: "ui-syncing", attr: { style: "display: none" },
    }) : null;

    if (badge) {
      badge.createSpan({ cls: "ui-syncing__star", text: "✦" });
      badge.appendText(t("app.status.syncing"));
      this.register(() => badge.remove());
    }

    // One read-only status check for all open tabs.
    this.registerInterval(window.setInterval(() => {
      syncing.value = !!(this.app as any).plugins.plugins["remotely-save"]?.isSyncing;
      if (badge) badge.style.display = syncing.value ? "flex" : "none";
    }, 500));

    // desktop: today's reminders; a click opens the calendar in the app tab
    useNotify(this, () => openUi("calendar"));
  }
}
