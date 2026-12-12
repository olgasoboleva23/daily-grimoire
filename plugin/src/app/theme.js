// One synced choice; only Winx containers inherit its palette (shared/styles/_themes.scss).
import { watch } from "vue";
import { useSettingsStore, THEMES, THEME_IMAGES } from "#/shared/config/index.js";
import { useFileChanges } from "#/shared/lib/use.js";

const settingsStore = useSettingsStore();

export function useTheme(plugin) {
  const { app } = plugin, body = document.body;
  const classes = THEMES.map(t => `ui-theme-${t.value}`);
  const images = THEMES.filter(t => t.value !== "winx")
    .map(t => `${THEME_IMAGES}/${t.value}.avif`);
  const clear = () => {
    body.classList.remove(...classes);
    body.style.removeProperty("--ui-theme-image");
  };

  const apply = () => {
    clear();
    if (settingsStore.theme !== "winx") {
      body.classList.add(`ui-theme-${settingsStore.theme}`);
      const file = app.vault.getFileByPath(`${THEME_IMAGES}/${settingsStore.theme}.avif`);

      body.style.setProperty("--ui-theme-image",
        file ? `url(${JSON.stringify(app.vault.getResourcePath(file))})` : "none");
    }

    app.workspace.trigger("ui:theme");
  };

  plugin.register(watch(() => settingsStore.theme, apply, { immediate: true, flush: "sync" }));
  // An image can arrive after config during sync.
  useFileChanges(plugin, apply, path => images.includes(path));
  plugin.register(clear);
}
