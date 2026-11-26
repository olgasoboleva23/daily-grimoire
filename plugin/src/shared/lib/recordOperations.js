// Apply a checked change to a fresh record inside its repository update.
import { say } from "#/shared/ui/notice.js";

export class RecordOperations {
  missingRecordMessage = "that record is gone";

  constructor(repository) {
    this.repository = repository;
  }

  change = async (id, check, edit) => {
    let problem = this.missingRecordMessage;
    const saved = await this.repository.update(id, record => {
      const result = check(record);

      if (result.valid) return edit(record, result.value);
      problem = result.problem;
      return null;
    });

    return saved || say(problem);
  };

  remove = async (id, check) => {
    let problem = this.missingRecordMessage;
    const saved = await this.repository.edit(all => {
      if (!Object.hasOwn(all, id) || !all[id]) return null;
      const result = check(all[id]);

      if (!result.valid) {
        problem = result.problem;
        return null;
      }

      const next = { ...all };

      delete next[id];
      return next;
    });

    return saved || say(problem);
  };
}
