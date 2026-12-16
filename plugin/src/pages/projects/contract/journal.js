// Validate editable journal fields and the reference chosen when creating an entry.
import { t as tr } from "#/shared/i18n/index.js";
import * as schema from "./journal.yaml";
import { check, fail } from "#/shared/lib/check.js";
import { isNoteLink } from "#/shared/vault/index.js";

export class ProjectJournalContract {
  static hasContent = schema.content;

  static emptyEntryMessage = tr("planning.projects.entryRequired");

  static #validate(validator, input) {
    const result = check(validator, input);

    if (!result.valid) return result;
    if (!isNoteLink(result.value.link)) return fail(tr("planning.projects.existingNote"));
    if (!this.hasContent(result.value)) return fail(this.emptyEntryMessage);
    return result;
  }

  static create = input => this.#validate(schema.entry, input);

  static update = input => this.#validate(schema.edit, input);
}
