<script setup>
import { computed, nextTick, ref } from "vue";
import { t } from "#/shared/i18n/index.js";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldList from "#/shared/ui/UiFieldList/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFoldablePanel from "#/shared/ui/UiFoldablePanel/index.vue";
import { useWrite } from "#/shared/ui/Window/index.ts";
import { MealSlot, MealSlotOperations } from "#/entities/food-log/index.js";

const props = defineProps({ slots: { type: Array, required: true } });
const emit = defineEmits(["done"]);
const { busy, run } = useWrite(emit);
const columns = [
  { key: "handle", name: "" },
  { key: "name", name: t("common.fields.name"), wide: true },
  { key: "cooking", name: t("food.slots.cooking"), narrow: true },
  { key: "archive", name: "" },
];
const rows = props.slots.map(slot => ({ ...slot, name: MealSlot.label(slot) }));
const active = ref(rows.filter(row => !row.is_archived));
const archive = ref(rows.filter(row => row.is_archived));
const ready = computed(() => active.value.every(row => row.name.trim()));
const handles = [];
const target = ref(null);

async function add() {
  active.value.push({ name: "", is_cooking_enabled: false, is_archived: false });
  await nextTick();
  handles[active.value.length - 1]?.scrollIntoView?.({ block: "nearest" });
}

function remove(index) {
  const [row] = active.value.splice(index, 1);

  if (row.id == null) return;
  if (!row.name.trim()) row.name = MealSlot.label(props.slots.find(slot => slot.id === row.id));
  row.is_archived = true;
  archive.value.push(row);
}

function restore(index) {
  const [row] = archive.value.splice(index, 1);

  row.is_archived = false;
  active.value.push(row);
}

function move(from, to) {
  if (to == null || from === to || to < 0 || to >= active.value.length) return;
  const [row] = active.value.splice(from, 1);

  active.value.splice(to, 0, row);
  handles[to]?.focus();
}

function start(event) {
  if (event.button !== 0) return;
  event.currentTarget.setPointerCapture(event.pointerId);
}

function track(event) {
  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
  target.value = active.value.findIndex((_, i) => {
    const rect = handles[i].getBoundingClientRect();

    return event.clientY >= rect.top && event.clientY <= rect.bottom;
  });
}

function save() {
  return run(() => MealSlotOperations.save([...active.value, ...archive.value], props.slots));
}
</script>

<template>
  <UiWindow
    :title="t('food.slots.title')"
    frame-class="ui-history-window meal-slots-window"
    :submit="t('common.actions.save')"
    :busy="busy"
    :ready="ready"
    @submit="save"
  >
    <div class="meal-slots ui-col ui-gap-xl">
      <span>{{ t("food.slots.hint") }}</span>
      <UiFieldList v-model="active" fixed :columns="columns">
        <template #handle="{ group, index }">
          <button
            :ref="el => handles[index] = el"
            class="meal-slots__handle"
            :class="{ 'meal-slots__target': target === index }"
            :title="t('food.slots.move', { name: group.name })"
            :aria-label="t('food.slots.move', { name: group.name })"
            @pointerdown="start"
            @pointermove="track"
            @pointerup="move(index, target)"
            @lostpointercapture="target = null"
            @keydown.up.prevent="move(index, index - 1)"
            @keydown.down.prevent="move(index, index + 1)"
          >⠿</button>
        </template>
        <template #name="{ group }">
          <UiFieldText
            v-model="group.name"
            :placeholder="t('common.fields.name')"
            :aria-label="t('common.fields.name')"
          />
        </template>
        <template #cooking="{ group }">
          <input
            v-model="group.is_cooking_enabled"
            type="checkbox"
            :aria-label="t('food.slots.cooking') + ' · ' + group.name"
          >
        </template>
        <template #archive="{ group, index }">
          <button @keydown.enter.stop @click="remove(index)">
            {{ t(group.id ? "food.slots.archive" : "common.actions.remove") }}
          </button>
        </template>
      </UiFieldList>
      <UiFoldablePanel
        v-if="archive.length"
        :title="t('food.slots.archivedList')"
        :count="archive.length"
        window-chevron
        @keydown.enter.stop
      >
        <UiField v-for="(row, index) in archive" :key="row.id" :name="row.name">
          <button @click="restore(index)">{{ t("food.slots.restore") }}</button>
        </UiField>
      </UiFoldablePanel>
    </div>
    <template #footer>
      <button @click="add">＋ {{ t("food.slots.add") }}</button>
    </template>
  </UiWindow>
</template>
