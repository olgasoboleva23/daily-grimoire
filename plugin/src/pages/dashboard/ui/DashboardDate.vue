<!-- The dashboard's date row (where the note had the Meta Bind field): the date field, ‹ ›, "today"
     when another day shows. @go(date): another day (null: today) -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { addDays } from "#/shared/lib/dates.js";
import UiButton from "#/shared/ui/UiButton/index.vue";

const props = defineProps({
  date: { type: String, required: true },    // the day it shows
  today: { type: String, required: true },
  phone: { type: Boolean, default: false },
});
const emit = defineEmits(["go"]);
const step = n => emit("go", addDays(props.date, n));
const typed = e => emit("go", e.target.value || null);   // emptied (the phone's "Reset"): today
const label = props.phone ? "☀️" : t("common.dates.today");
</script>

<template>
  <div class="ui-date"><input type="date" :value="date" @change="typed"></div>
  <UiButton kind="nav" :title="t('widgets.date.previous')" @click="step(-1)">‹</UiButton>
  <UiButton
    kind="nav"
    :title="t('widgets.date.next')"
    mirrored
    @click="step(1)"
  >›</UiButton>
  <UiButton
    v-if="date !== today"
    kind="chip"
    :title="t('common.dates.today')"
    @click="emit('go', null)"
  >{{ label }}</UiButton>
</template>
