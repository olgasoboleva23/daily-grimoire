// Link an existing task to the training column in the food journal.
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { setTrainingTask } from "#/entities/food-log/index.js";
import { pickTask } from "#/entities/task/index.js";

export async function pickTrainingTask() {
  const pick = await pickTask();

  if (!pick) return;
  if (pick.isNew) return void say(t("widgets.food.trainingHint"));
  await setTrainingTask(pick.id);
}
