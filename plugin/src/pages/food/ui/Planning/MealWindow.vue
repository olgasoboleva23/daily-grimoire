<script setup>
import { computed, ref } from "vue";
import { d, t } from "#/shared/i18n/index.js";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";

const props = defineProps({
  name: { type: String, required: true },
  days: { type: Array, required: true },
  date: { type: String, required: true },
  archived: Boolean,
  until: { type: String, required: true },
});
defineEmits(["done"]);
const selected = ref(props.date);
const day = computed(() => props.days.find(row => row.date === selected.value));
const dates = props.days.map(({ date }) => ({
  label: d(date, { weekday: "short", timeZone: "UTC" }), value: date,
}));
const states = ["planned", "eaten", "skipped"].map(value =>
  ({ label: t(`food.plan.${value}`), value }));
const short = date => d(date, { day: "numeric", month: "short", timeZone: "UTC" });
</script>

<template>
  <UiWindow :title="name">
    <div class="ui-col ui-gap-xl">
      <div v-if="days.length > 1" class="ui-row ui-wrap ui-gap-xs">
        <UiFieldChoice v-model="selected" :choices="dates" />
      </div>
      <div class="ui-row ui-wrap ui-gap-s">
        <strong>{{ short(selected) }}</strong>
        <UiFieldChoice
          :choices="states"
          :model-value="day.status"
          @update:model-value="$emit('done', { day, status: $event })"
        />
      </div>
      <button @click="$emit('done', { action: 'replace' })">{{ t("food.plan.replace") }}</button>
      <button v-if="!archived" @click="$emit('done', { action: 'resize' })">
        {{ t("food.plan.duration") }} · {{ short(until) }}
      </button>
      <button @click="$emit('done', { action: 'clear', day })">{{ t("food.plan.clear") }}</button>
    </div>
  </UiWindow>
</template>
