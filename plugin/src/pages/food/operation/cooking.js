import { and, eq, inArray, isNull } from "drizzle-orm";
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { addDays } from "#/shared/lib/dates.js";
import { FoodTask, TaskGroup, TaskOccurrence, TaskOperations } from "#/entities/task/index.js";
import { MealPlanOperations } from "#/entities/food-log/index.js";
import { meal_plan_tasks as links, task_occurrences as occurrences } from "#/shared/db/index.js";
import { MealPlanTask } from "../model/mealPlanTask.js";

export class CookingOperations {
  static index({ ids }) {
    if (!ids.length) return [];
    return MealPlanTask.read(() => MealPlanTask.select({
      dayId: links.day_id, role: links.role, occurrence: occurrences,
    }).innerJoin(occurrences, eq(occurrences.id, links.occurrence_id))
      .where(inArray(links.day_id, ids)).all());
  }

  static schedule(choices) {
    return TaskOperations.transaction(tasks => {
      for (const { plan, role, taskId } of choices) {
        const task = tasks.record(taskId);

        if (!task || task.archived || !MealPlanOperations.current(plan))
          return say(t("app.status.changed"));
        const day = plan.days[0];
        const date = role === "prepare" ? addDays(day.date, -1) : day.date;
        const existing = MealPlanTask.select().where(and(
          eq(links.day_id, day.id), eq(links.role, role),
        )).get();

        if (existing) {
          const linked = TaskOccurrence.find(existing.occurrence_id);

          if (linked.task_id !== taskId) return say(t("app.status.changed"));
          continue;
        }

        const match = TaskOccurrence.select().where(and(
          eq(occurrences.task_id, taskId), eq(occurrences.date, date),
          isNull(occurrences.parent), isNull(occurrences.skipped_on),
        )).orderBy(occurrences.id).get();
        const row = match ?? tasks.replace([], [
          TaskGroup.fromRecord({ date }, taskId, tasks.familyRecords(taskId, task)),
        ])[0];

        FoodTask.insert().values({ task_id: taskId }).onConflictDoNothing().run();
        MealPlanTask.insert().values({ day_id: day.id, role, occurrence_id: row.id }).run();
      }

      return choices.length > 0;
    });
  }
}
