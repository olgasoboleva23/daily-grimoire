import { ItemView, Keymap, type WorkspaceLeaf } from "obsidian";
import { app } from "./app.js";
import { UI_VIEW } from "#/shared/config/pages.js";

interface UiView extends ItemView {
  go(page: string, params?: object, e?: MouseEvent | null): Promise<void>;
}

// Opening the app: ✨, the command and the reminders go to the app tab used last, or open one
// (pinned) on the dashboard; `newTab`: another one, not pinned. With a page: that page in it.
export async function openUi(page?: string, params = {}, newTab = false) {
  const { workspace } = app;
  const newest = (a: any, b: any) => (b.activeTime ?? 0) - (a.activeTime ?? 0);
  let leaf: WorkspaceLeaf | undefined = newTab ? undefined
    : workspace.getLeavesOfType(UI_VIEW).sort(newest)[0];

  if (!leaf) {
    // a fresh tab opens on its page in one call: no dashboard step to go Back to
    leaf = workspace.getLeaf("tab");
    const state = page ? { page, [page]: params } : undefined;

    await leaf.setViewState({ type: UI_VIEW, active: true, state });
    if (!newTab) leaf.setPinned(true);
    await workspace.revealLeaf(leaf);
    return leaf;
  }

  await workspace.revealLeaf(leaf);   // loads a tab still deferred since the start
  if (page) await (leaf.view as UiView).go(page, params);
  return leaf;
}

export const inUi = () => app.workspace.getActiveViewOfType(ItemView)?.getViewType() === UI_VIEW;

// Preserve the app tab when following a note link.
export function openNote(href: string, sourcePath: string, e?: MouseEvent | null) {
  return void app.workspace.openLinkText(href, sourcePath, Keymap.isModEvent(e) || inUi());
}
