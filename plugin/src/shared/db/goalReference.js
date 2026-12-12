// Resolve the immutable goal key a task keeps, including a key without an active goal.
// A hidden key receives its dashboard position when the goal is added.
import { eq } from "drizzle-orm";
import { goals } from "./tables.js";

export function goalIdFor(orm, key) {
  if (key == null) return null;
  const row = orm.select({ id: goals.id }).from(goals).where(eq(goals.key, key)).get();

  return row?.id ?? orm.insert(goals).values({ key, name: key, position: 0, is_deleted: 1 })
    .returning({ id: goals.id }).get().id;
}
