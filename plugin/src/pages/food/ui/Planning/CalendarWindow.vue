<script setup>
import { computed, reactive } from "vue";
import { d, t } from "#/shared/i18n/index.js";
import { addDays } from "#/shared/lib/dates.js";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldPick from "#/shared/ui/UiFieldPick/index.vue";
import { useWrite } from "#/shared/ui/Window/index.ts";
import { pickExistingTask, taskName, useTaskStore } from "#/entities/task/index.js";
import { CookingOperations } from "../../operation/cooking.js";

const props = defineProps({
  cooks: { type: Array, required: true },
  links: { type: Array, required: true },
});
const emit = defineEmits(["done"]);
const { busy, run } = useWrite(emit);
const tasks = useTaskStore();
const rows = reactive(props.cooks.flatMap(({ plan, date, name }) =>
  ["cook", "prepare"].map(role => {
    const link = props.links.find(l => l.dayId === plan.days[0].id && l.role === role);

    return {
      name, plan, role, taskId: link?.occurrence.task_id ?? null, linked: !!link,
      date: role === "cook" ? date : addDays(date, -1),
      checked: role === "cook" && !link,
    };
  })));
const checked = computed(() => rows.filter(row => row.checked));
const ready = computed(() => checked.value.length && checked.value.every(row => row.taskId));
const pick = () => pickExistingTask(() => true);

function hint(row) {
  const date = d(row.date, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const match = row.taskId && tasks.rows.some(r => r.task_id === row.taskId && r.date === row.date
    && !r.parent && !r.skipped_on);
  const status = row.linked ? t("food.plan.linked") : match ? t("food.plan.link") : "";

  return [date, status].filter(Boolean).join(" · ");
}
</script>

<template>
  <UiWindow
    :title="t('food.plan.calendar')"
    :submit="t('food.plan.calendar') + ' · ' + checked.length"
    :busy="busy"
    :ready="!!ready"
    @submit="run(() => CookingOperations.schedule(checked))"
  >
    <UiField
      v-for="row in rows"
      :key="row.plan.id + row.role"
      :name="row.role === 'cook' ? row.name : t('food.plan.prepare') + ' · ' + row.name"
      :description="hint(row)"
    >
      <span v-if="row.linked">{{ taskName(row.taskId) }}</span>
      <template v-else>
        <UiFieldPick
          v-model="row.taskId"
          :pick="pick"
          :show="taskName"
          :clear="false"
          @update:model-value="row.checked = true"
        />
        <input
          v-model="row.checked"
          type="checkbox"
          :aria-label="row.name + ' · ' + row.date"
        >
      </template>
    </UiField>
  </UiWindow>
</template>
