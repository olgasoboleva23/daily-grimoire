import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { MealSlot } from "../model/mealSlot.js";
import { FoodContract } from "../contract/food.js";

export class MealSlotOperations extends RecordOperations {
  static index() {
    return MealSlot.read(() => MealSlot.select().orderBy(MealSlot.table.position,
      MealSlot.table.id).all());
  }

  static save(input, before) {
    const result = FoodContract.slots(input, before);

    if (!result.valid) return say(result.problem);
    return MealSlot.transaction(() => {
      const current = this.index();

      if (!this.matches(current, before)) return say(t("app.status.changed"));
      const stored = new Map(current.map(row => [row.id, row]));

      for (const [position, row] of result.value.entries()) {
        const { id, name, is_cooking_enabled, is_archived } = row;
        const old = stored.get(id);
        const fields = { position, name, is_cooking_enabled, is_archived };

        if (old) {
          if (name === MealSlot.label(old)) fields.name = old.name;
          MealSlot.updateChanged(id, fields, old);
        } else MealSlot.insert().values(fields).run();
      }

      return true;
    });
  }
}
