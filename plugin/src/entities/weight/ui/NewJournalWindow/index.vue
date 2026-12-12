<!-- ✦ New journal (the New journal command, the weight card's ＋): a Title, the Reasons (a line
     each, + one more, × one off; empty ones dropped by the write), the Days after a meal used on
     the Food page. Resolves the saved journal ID. -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldList from "#/shared/ui/UiFieldList/index.vue";
import { filled, useWrite } from "#/shared/ui/Window/index.ts";
import { createJournal } from "../../operation/journal.js";

const emit = defineEmits(["done"]);

const REASONS = [{ key: "reason", name: t("widgets.journal.reason"), wide: true }];
const v = reactive({ title: "", reasons: [], lag: 0 });
const ready = computed(() => filled(v.title));
const { busy, run } = useWrite(emit);

const create = () => run(() => createJournal({
  name: v.title, reasons: v.reasons.map(g => g.reason ?? ""), lag: v.lag ?? 0,
}));
</script>

<template>
  <UiWindow
    :title="t('widgets.journal.new')"
    :submit="t('common.actions.create')"
    :ready="ready"
    :busy="busy"
    @submit="create"
  >
    <UiField :name="t('common.fields.title')">
      <UiFieldText v-model="v.title" :placeholder="t('widgets.journal.example')" />
    </UiField>
    <UiFieldList v-model="v.reasons" :name="t('widgets.journal.reasons')" :columns="REASONS">
      <template #reason="{ group }">
        <UiFieldText v-model="group.reason" :placeholder="t('widgets.journal.reasonExample')" />
      </template>
    </UiFieldList>
    <UiField :name="t('widgets.journal.daysAfterMeal')">
      <UiFieldText v-model="v.lag" type="number" placeholder="0" />
    </UiField>
  </UiWindow>
</template>
