<!-- The dashboard's date row (where the note had the Meta Bind field): the date field, ‹ ›, "today"
     when another day shows. @go(date): another day (null: today) -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { addDays } from "#/shared/lib/dates.js";
import UiDateNav from "#/shared/ui/UiDateNav.vue";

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
  <UiDateNav
    :previous="t('widgets.date.previous')"
    :next="t('widgets.date.next')"
    :today="date === today ? null : label"
    @step="step"
    @today="emit('go', null)"
  />
</template>
