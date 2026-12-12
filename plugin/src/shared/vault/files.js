import { app } from "#/shared/host/index.js";

export const edit = (path, fn) => {
  const file = app.vault.getFileByPath(path);

  return file ? app.vault.process(file, fn) : Promise.resolve();
};

/** @returns {<T>(fn: () => Promise<T>) => Promise<T>} */
export function serial() {
  let last = Promise.resolve();

  return fn => {
    const run = last.then(fn);

    last = run.catch(() => {});
    return run;
  };
}

// A linked note must exist in the vault.
export const isNoteLink = link => !link || (/\.md$/i.test(link) && !!app.vault.getFileByPath(link));
