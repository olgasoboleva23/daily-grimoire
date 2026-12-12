<script setup>
import { t } from "#/shared/i18n/index.js";
import { ref } from "vue";
import { logBody } from "#/entities/weight/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import { useWrite } from "#/shared/ui/Window/index.ts";

const props = defineProps({
  title: { type: String, required: true },
  journalId: { type: Number, required: true },
  entry: { type: Object, required: true },
  reasons: { type: Array, required: true },
});
const emit = defineEmits(["done"]);
const { busy, run } = useWrite(emit);

const level = ref(props.entry.level);
const reasons = ref([...props.entry.reasons]);
const options = [...new Set([...props.reasons, ...reasons.value])];

function pick(reason) {
  reasons.value = reasons.value.includes(reason)
    ? reasons.value.filter(label => label !== reason)
    : [...reasons.value, reason];
}

function save() {
  const { journalId, entry } = props;

  return run(() => logBody(journalId, level.value, reasons.value, entry.date, entry.id));
}
</script>

<template>
  <UiWindow
    :title="title"
    :submit="t('common.actions.save')"
    :busy="busy"
    @submit="save"
  >
    <UiField :name="t('widgets.journal.level')">
      <div class="ui-flex ui-wrap ui-gap-s">
        <UiButton
          v-for="n in [0, 1, 2, 3]"
          :key="n"
          kind="toggle"
          :on="level === n"
          :aria-pressed="level === n"
          @click="level = n"
        >{{ n }}</UiButton>
      </div>
    </UiField>
    <UiField v-if="options.length" :name="t('widgets.journal.reasons')">
      <div class="ui-flex ui-wrap ui-gap-s">
        <UiButton
          v-for="reason in options"
          :key="reason"
          kind="toggle"
          :on="reasons.includes(reason)"
          :aria-pressed="reasons.includes(reason)"
          @click="pick(reason)"
        >{{ reason }}</UiButton>
      </div>
    </UiField>
  </UiWindow>
</template>
