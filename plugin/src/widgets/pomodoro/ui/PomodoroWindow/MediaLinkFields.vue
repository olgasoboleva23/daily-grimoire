<script setup>
import { t } from "#/shared/i18n/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";

const entry = defineModel({ type: Object, default: null });
const props = defineProps({
  items: { type: Array, required: true },
  selected: { type: [Number, String], required: true },
  labels: { type: Object, required: true },
  validateUrl: { type: Function, required: true },
});
const emit = defineEmits(["choose", "remove"]);

function removeSelected() {
  const next = Math.min(props.selected, props.items.length - 2);

  emit("remove", props.selected, next);
}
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
      <option v-if="!items.length" value="" disabled>{{ t("widgets.music.chooseAction") }}</option>
      <option v-for="(item, i) in items" :key="i" :value="i">
        {{ item.name || labels.unnamed }}
      </option>
      <option value="add">{{ labels.add }}</option>
    </select>
    <UiButton
      v-if="typeof selected === 'number' && selected < items.length"
      kind="text"
      :title="t('widgets.music.removeFromList')"
      @click="removeSelected"
    >{{ t("common.actions.remove") }}</UiButton>
  </UiField>
  <template v-if="entry">
    <UiField class="ui-wrap" :name="t('common.fields.title')">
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
