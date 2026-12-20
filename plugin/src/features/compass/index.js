import { openWindow } from "#/shared/ui/Window/index.ts";
import CompassWindow from "./ui/CompassWindow.vue";

export { default as CompassButton } from "./ui/CompassButton.vue";

export const openCompass = (options = {}) => openWindow(CompassWindow, options);
