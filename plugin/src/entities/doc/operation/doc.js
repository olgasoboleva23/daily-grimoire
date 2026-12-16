// Create a note from its template at the fixed or next available path.
import { say } from "#/shared/ui/notice.js";
import { DocContract } from "../contract/doc.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { Doc } from "../model/doc.js";
import { docExists, fileNames, writeDoc } from "../model/repository/docs.js";

class DocOperations {
  static async createDoc(template, input, destination = template?.folder) {
    const result = DocContract.create(template, input, destination);

    if (!result.valid) return say(result.problem);
    const { kind, values, folder } = result.value;
    const doc = new Doc(kind.note(values, todayYmd()));
    const name = kind.file ? kind.file(values, fileNames(folder)) : values.title;
    const path = kind.link ? `${kind.link(folder, values)}.md` : Doc.path(folder, name, docExists);

    return writeDoc(folder, path, doc.text);
  }
}

export const { createDoc } = DocOperations;
