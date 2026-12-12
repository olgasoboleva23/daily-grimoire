// Vault locations shared by the plugin and its Obsidian integrations.
export const DATA = "00 System/Data";
export const DATABASE = `${DATA}/daily-grimoire.sqlite`;

// Tasks' v1 commands accept a note path alongside each occurrence's native line.
export const TASKS = `${DATA}/Tasks`;
export const MASTER = `${TASKS}/Master.md`;

export const FINANCE_PAGE = "02 Areas/Finance.md";
export const LEDGER = `${DATA}/Finance/Ledger`;
export const SUPPLIES = `${DATA}/Supplies`;
export const SAVINGS = `${DATA}/Savings`;

export const ASSETS = "00 System/Assets", STICKERS = `${ASSETS}/stickers`;

export const THEME_IMAGES = `${ASSETS}/themes`;

export const SOUNDS = `${ASSETS}/winx music`;

// the daily notes: the folder set in Obsidian's Daily notes (the vault's root when none)
export const dailyFolder = app =>
  app.internalPlugins.getPluginById("daily-notes")?.instance?.options?.folder
    ?.replace(/\/$/, "") ?? "";
