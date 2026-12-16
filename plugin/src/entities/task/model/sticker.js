import { eq } from "drizzle-orm";
import { stickers } from "#/shared/db/index.js";
import { RecordModel } from "#/shared/lib/recordModel.js";

export class Sticker extends RecordModel {
  static scope = "tasks";
  static table = stickers;

  // A newly selected file gets a row only when its task or step is saved.
  static idFor(sticker) {
    if (!sticker) return null;
    if (sticker.id != null) return sticker.id;
    const { path } = sticker;
    const existing = this.select().where(eq(stickers.path, path)).get();

    return existing?.id ?? this.insert().values({ path }).returning({ id: stickers.id }).get().id;
  }
}
