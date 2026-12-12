// The Projects tab's state: what Obsidian saves with the workspace layout and gives back after a
// restart. `open` null = the list; a project's key = its page. `filter`: the list's status tab.

export const DEFAULT = Object.freeze({ open: null, filter: "all" });

export const FILTERS = ["all", "idea", "active", "paused", "done"];

// a saved state as a whole one: unknown or broken fields get their defaults
export function readState(saved) {
  const s = saved && typeof saved === "object" ? saved : {};

  // TODO: remove the v6 workspace key conversion once layouts from v6 are retired.
  const open = typeof s.open === "string" && /^p[1-9]\d*$/.test(s.open)
    ? Number(s.open.slice(1)) : s.open;

  return {
    open: Number.isSafeInteger(open) && open > 0 ? open : null,
    filter: FILTERS.includes(s.filter) ? s.filter : "all",
  };
}
