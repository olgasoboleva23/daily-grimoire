<!-- A titled history of dated values, newest first. -->
<script setup>
import { computed } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";

defineOptions({ inheritAttrs: false });
const props = defineProps({
  title: { type: String, required: true },
  editable: Boolean,
  entries: { type: Array, required: true },
});
defineEmits(["done"]);
const rows = computed(() => [...props.entries].sort((a, b) => b.date.localeCompare(a.date)));
</script>

<template>
  <UiWindow :title="title">
    <UiEmpty v-if="!rows.length" text="No entries yet" />
    <UiField
      v-for="(row, i) in rows"
      :key="i"
      :name="row.date"
      :text="editable ? null : row.value"
    >
      <template v-if="editable">
        <span class="ui-field__label">{{ row.value }}</span>
        <UiButton
          kind="round"
          :title="`Изменить дату · ${row.value} · ${row.date}`"
          @click="$emit('done', row)"
        >✎</UiButton>
      </template>
    </UiField>
  </UiWindow>
</template>
