import { Component } from "obsidian";

export const settle = () => new Promise(resolve => setImmediate(resolve));

export function fixture(files) {
  const plugin = new Component(), events = new Map(), reads = [];
  const on = (name, fn) => {
    events.set(name, fn);
    return { off: () => events.delete(name) };
  };
  plugin.app = {
    vault: { on, getFileByPath: path => path in files ? { path } : null,
      cachedRead: async file => { reads.push(file.path); return files[file.path]; } },
    workspace: { layoutReady: true }, metadataCache: { on },
  };
  return { plugin, reads, fire: (name, path) => events.get(name)?.({ path }) };
}
