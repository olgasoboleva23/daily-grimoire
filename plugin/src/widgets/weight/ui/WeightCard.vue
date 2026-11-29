<!-- The journal folder loads asynchronously, with its own file and metadata changes. -->
<script setup>
import UiWidget from "#/shared/ui/UiWidget.vue";
import { readJournals } from "#/entities/weight/index.js";
import { JOURNALS } from "#/shared/config/index.js";
import WeightForm from "./index.vue";

defineProps({
  day: { type: String, required: true },
  today: { type: String, required: true },
});
defineEmits(["drawn"]);
</script>

<template>
  <UiWidget
    v-slot="{ data }"
    :card="{ title: 'Weight' }"
    :load="readJournals"
    :watches="[`${JOURNALS}/`]"
  >
    <WeightForm
      :journals="data"
      :day="day"
      :today="today"
      @drawn="$emit('drawn')"
    />
  </UiWidget>
</template>
