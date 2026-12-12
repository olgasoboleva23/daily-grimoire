<!-- The recipe book (block ui-recipes; dishes.json): a search (a dish's name
     or an ingredient) and ＋ Dish, the tabs (All, the dish types from ⚙ Settings, Other;
     the counts follow the search; the tab picked: the app tab's
     saved ui.state.food), then a row a dish by name: 🍲 its name (📄: it has a recipe
     note; a click opens its window), its ingredients, its marks' icons, 🛒 its products onto the
     shopping list (asked first), ✏️ the dish form. A cooked dish and an ordered one look alike -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { computed, inject, ref } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiTable from "#/shared/ui/UiTable/index.vue";
import UiTabs from "#/shared/ui/UiTabs/index.vue";
import { useSettingsStore } from "#/shared/config/index.js";
import { openDishForm } from "#/features/edit-dish/index.js";
import { openCart } from "#/features/add-to-list/index.js";
import { Dish } from "#/entities/dish/index.js";
import { openDish } from "#/widgets/dish-window/index.js";

const settingsStore = useSettingsStore();

const props = defineProps({ state: { type: Object, required: true } });
const d = computed(() => props.state.data);
const query = ref("");
const saved = inject("ui").state.food;
const courses = computed(() => [
  { key: "all", text: t("food.book.all") },
  ...settingsStore.dishTypes.map(type => ({ key: type.key, text: type.name })),
  { key: "other", text: t("food.book.other") },
]);
// the tab shown: the saved one while ⚙ Settings has it, else all
const course = computed(() =>
  courses.value.some(c => c.key === saved.course) ? saved.course : "all");

const icons = computed(() => new Map(d.value.marks.map(m => [m.id, m.icon])));
const rows = computed(() => d.value.dishes.map(x => ({
  ...x, ingredients: x.ingredients.map(Dish.ingredientText).join(", "),
  icons: x.marks.map(t => icons.value.get(t) ?? "").join(""),
})));
const found = computed(() => {
  const q = query.value.trim().toLowerCase();

  return q ? rows.value.filter(r => `${r.name} ${r.ingredients}`.toLowerCase().includes(q))
    : rows.value;
});
const inCourse = (r, c) => c === "all" || (r.type || "other") === c;
const tabs = computed(() => courses.value.map(({ key, text }) =>
  ({ key, text: `${text} ${found.value.filter(r => inCourse(r, key)).length}` })));
const shown = computed(() => found.value.filter(r => inCourse(r, course.value)));
const columns = [
  { key: "name", label: t("food.book.dish"), class: "ui-recipes__dish" },
  { key: "ingredients", label: t("common.fields.ingredients") },
  { key: "icons", label: t("common.fields.marks"), align: "center" },
  { key: "actions", label: "" },
];

// a write: a failure said (the page draws again from the files when one works)
const act = async write => {
  try { await write(); } catch (e) {
    console.error(e);
    say(t("common.status.saveFailed", { error: e.message }));
  }
};

const dish = id => d.value.dishes.find(x => x.id === id);

const cart = id => act(() => openCart(dish(id)));

const edit = id => act(() => openDishForm(dish(id)));
</script>

<template>
  <div class="ui-recipes">
    <div class="ui-recipes__head ui-row ui-gap-m">
      <UiFieldText
        v-if="rows.length"
        v-model="query"
        kind="field"
        class="ui-recipes__search ui-grow"
        :placeholder="t('food.book.search')"
      />
      <span v-else class="ui-grow" />
      <UiButton kind="pill" class="ui-recipes__add" @click="act(() => openDishForm())">
        {{ t("food.book.addDish") }}
      </UiButton>
    </div>
    <UiEmpty v-if="!rows.length" :text="t('food.book.noDishes')" />
    <UiTabs
      v-else
      :model-value="course"
      class="ui-recipes__tabs"
      :tabs="tabs"
      @update:model-value="c => saved.course = c"
    />
    <div v-if="rows.length && !shown.length" class="ui-recipes__none">
      {{ t(query.trim() ? "food.book.noResults" : "food.book.emptyCategory") }}
    </div>
    <UiTable
      v-else-if="rows.length"
      sticky-header
      sticky-first-column
      mobile-cards
      :columns="columns"
      :rows="shown"
      :row-key="r => r.id"
    >
      <template #cell="{ row, col }">
        <span
          v-if="col.key === 'name'"
          class="ui-recipes__name"
          @click="openDish(row.id)"
        >🍲 {{ row.name }}{{ row.link ? " 📄" : "" }}{{ row.missing ? " ⚠" : "" }}</span>
        <span
          v-else-if="col.key === 'ingredients'"
          class="ui-recipes__ingredients"
        >{{ row.ingredients }}</span>
        <span v-else-if="col.key === 'icons'" class="ui-recipes__marks">{{ row.icons }}</span>
        <span v-else class="ui-row ui-gap-xs">
          <UiButton
            kind="text"
            :title="t('food.book.addToList')"
            class="ui-recipes__cart"
            @click="cart(row.id)"
          >🛒</UiButton>
          <UiButton kind="text" :title="t('food.book.editDish')" @click="edit(row.id)">✏️</UiButton>
        </span>
      </template>
    </UiTable>
  </div>
</template>
