// Read savings notes and their metadata from the vault.
import { app } from "#/shared/host/index.js";
import { SAVINGS } from "#/shared/config/index.js";

export function readJars(app) {
  const files = (app.vault.getFolderByPath(SAVINGS)?.children ?? [])
    .filter(f => f.extension === "md");

  return Promise.all(files.map(async file => ({
    file, text: await app.vault.cachedRead(file),
    props: app.metadataCache.getFileCache(file)?.frontmatter ?? {},
  })));
}

// The jar's default amount, or null when the user enters their share.
export function paydaySum(path) {
  const sum = app.metadataCache.getCache(path)?.frontmatter?.per_payday;

  return sum == null || !Number.isFinite(Number(sum)) ? null : Number(sum);
}
