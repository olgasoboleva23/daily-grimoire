// A template document and its destination filename.
import { Model } from "#/shared/lib/model.js";
import { markdown } from "../contract/markdown.js";

export class Doc extends Model {
  get props() { return this.record.props ?? {}; }
  get title() { return this.record.title ?? null; }
  get body() { return this.record.body ?? ""; }
  get sections() { return this.record.sections ?? {}; }
  get text() { return markdown(this); }

  static path(folder, title, exists) {
    const name = title.replace(/[\\/:*?"<>|#^[\]]/g, "").trim() || "Untitled";
    let path = `${folder}/${name}.md`;

    for (let i = 1; exists(path); i++) path = `${folder}/${name} ${i}.md`;
    return path;
  }
}
