<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, ref } from "vue";
import { cycleDateLimits, saveCycleDate, useCycleStore } from "#/entities/cycle/index.js";
import { addDays, isDate, todayYmd } from "#/shared/lib/dates.js";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import { useWrite } from "#/shared/ui/Window/index.ts";

const props = defineProps({ boundary: { type: Object, required: true } });
const emit = defineEmits(["done"]);
const { busy, run } = useWrite(emit);
const store = useCycleStore();
const limits = computed(() => cycleDateLimits(store.log ?? [], props.boundary, todayYmd()));
const suggested = addDays(limits.value?.max ?? todayYmd(), -2);
const { start } = props.boundary;
const date = ref(props.boundary.date ?? (suggested < start ? start : suggested));
const label = props.boundary.kind === "start"
  ? t("widgets.cycle.firstDay") : t("widgets.cycle.lastDay");
const ready = computed(() => limits.value && isDate(date.value)
  && (!limits.value.min || date.value >= limits.value.min) && date.value <= limits.value.max);
</script>

<template>
  <UiWindow
    :title="boundary.date ? t('common.actions.editDate') : t('widgets.cycle.finish')"
    :submit="t('common.actions.save')"
    :ready="!!ready"
    :busy="busy"
    @submit="run(() => saveCycleDate(boundary, date))"
  >
    <UiField class="ui-wrap" :name="label">
      <UiFieldText
        v-model="date"
        type="date"
        :aria-label="label"
        :min="limits?.min"
        :max="limits?.max"
      />
    </UiField>
    <p v-if="!limits" role="status">{{ t("widgets.cycle.entryChanged") }}</p>
  </UiWindow>
</template>
