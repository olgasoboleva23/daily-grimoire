<script setup>
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";

const entry = defineModel({ type: Object, default: null });
defineProps({
  items: { type: Array, required: true },
  selected: { type: [Number, String], required: true },
  labels: { type: Object, required: true },
  validateUrl: { type: Function, required: true },
});
defineEmits(["choose"]);
</script>

<template>
  <UiField class="ui-wrap" :name="labels.list">
    <select
      :value="selected"
      class="dropdown"
      style="--dropdown-fitted-width: 100%"
      :aria-label="labels.list"
      @change="$emit('choose', $event.target.value)"
    >
      <option v-for="(item, i) in items" :key="i" :value="i">
        {{ item.name || labels.unnamed }}
      </option>
      <option value="add">{{ labels.add }}</option>
    </select>
  </UiField>
  <template v-if="entry">
    <UiField class="ui-wrap" name="Название">
      <UiFieldText
        :model-value="entry.name"
        :aria-label="labels.name"
        @update:model-value="entry = { ...entry, name: $event }"
      />
    </UiField>
    <UiField class="ui-wrap" :name="labels.url">
      <UiFieldText
        :model-value="entry.url"
        type="url"
        :aria-label="labels.url"
        :placeholder="labels.placeholder"
        @update:model-value="entry = { ...entry, url: $event }"
      />
      <span v-if="entry.url && !validateUrl(entry.url)">{{ labels.invalid }}</span>
    </UiField>
  </template>
</template>
