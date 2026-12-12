import { Collection } from "#/shared/db/collection.js";

// Replace all fixture rows in one transaction and publish the same scope as the repository.
export function seedRecords(repository, records) {
  return Collection.write(repository.scope, ({ orm }) => {
    orm.delete(repository.table).run();
    for (const [id, record] of Object.entries(records)) repository.save(orm, Number(id), record);
    return true;
  });
}
