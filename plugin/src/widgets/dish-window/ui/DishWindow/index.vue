<!-- A dish's viewer (block ui-dish; open.js opens it): its marks, its
     ingredients with their amounts (an alternative's products under theirs, «↳ chicken 500 г»;
     a product gone: struck out), the buttons (🛒 its products onto the shopping list, asked
     first; ✏️ the dish form, 📄 the recipe note, 🗑), then the note's steps drawn by Obsidian
     (without its properties). An ordered dish has no note -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { computed, inject, nextTick, ref, watch } from "vue";
import { MarkdownRenderer } from "obsidian";
import { confirm, WINDOW } from "#/shared/ui/Window/index.ts";
import { openNote, app } from "#/shared/host/index.js";
import UiField from "#/shared/ui/UiField/index.vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import { openDishForm } from "#/features/edit-dish/index.js";
import { openCart } from "#/features/add-to-list/index.js";
import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import { removeDish, portionIngredients } from "#/entities/dish/index.js";

const foodCatalogStore = useFoodCatalogStore();

defineOptions({ inheritAttrs: false });
const props = defineProps({
  dish: { type: Number, required: true },
});
const ctx = inject(WINDOW);

const data = computed(() => foodCatalogStore.recipes);
const d = computed(() => data.value.dishes.find(x => x.id === props.dish) ?? null);
const marks = computed(() =>
  (data.value?.marks ?? []).filter(m => d.value?.marks.includes(m.id)));
const steps = ref(null);
const factor = ref(1);
const portions = [0.5, 1, 2, 3, 4];
const ingredients = computed(() => portionIngredients(d.value?.ingredients ?? [], factor.value));

const noteName = path => path.split("/").pop().replace(/\.md$/i, "");

// the recipe note, its properties cut off, drawn as Obsidian draws a note
async function draw(link, _previous, onCleanup) {
  let cancelled = false;

  onCleanup(() => { cancelled = true; });
  await nextTick();
  const target = steps.value;
  const file = link && app.vault.getFileByPath(link);

  if (cancelled || !target || !file) return;
  const text = (await app.vault.cachedRead(file)).replace(/^---\n[\s\S]*?\n---\n/, "");

  if (cancelled) return;
  target.replaceChildren();
  await MarkdownRenderer.render(app, text, target, file.path, ctx.owner);
}

watch(() => d.value?.link, draw, { immediate: true });

// a write: a failure said
const act = async write => {
  try { await write(); } catch (e) {
    console.error(e);
    say(t("common.status.saveFailed", { error: e.message }));
  }
};

const cart = () => act(() => openCart(d.value, ingredients.value));

const edit = () => act(() => openDishForm(d.value));

function open(e) {
  openNote(d.value.link, "", e);
  ctx.close();
}

const remove = () => act(async () => {
  const yes = await confirm(t("widgets.dish.confirmDelete"), [
    { name: t("widgets.dish.dish"), text: d.value.name },
  ]);

  if (yes && await removeDish(props.dish)) ctx.close();
});
</script>

<template>
  <UiWindow :title="d ? `🍲 ${d.name}` : '🍲'" frame-class="ui-dish-window">
    <div v-if="data && !d" class="ui-dish__empty">{{ t("widgets.dish.gone") }}</div>
    <div v-else-if="d" class="ui-dish">
      <div v-if="marks.length" class="ui-dish__marks">
        <span v-for="m in marks" :key="m.id" class="ui-dish__mark">{{ m.icon }} {{ m.name }}</span>
      </div>
      <UiField
        v-if="ingredients.some(i => i.amount || i.alt.some(a => a.amount))"
        :name="t('widgets.dish.portions')"
      >
        <select v-model="factor" class="dropdown" :aria-label="t('widgets.dish.portions')">
          <option v-for="n in portions" :key="n" :value="n">×{{ n === 0.5 ? "½" : n }}</option>
        </select>
      </UiField>
      <ul class="ui-dish__ingredients">
        <li
          v-for="(i, n) in ingredients"
          :key="n"
          :class="['ui-dish__ingredient', { 'ui-dish__ingredient--gone': i.missing }]"
        >
          <span class="ui-dish__product">{{ i.name }}</span>
          <span
            v-if="i.amount"
            class="ui-dish__amount"
          >{{ i.amount }} <small
            v-if="i.original"
          >{{ t("widgets.dish.original") }}</small></span>
          <div
            v-for="(a, k) in i.alt"
            :key="k"
            :class="['ui-dish__alt', { 'ui-dish__alt--gone': a.missing }]"
          >
            ↳ <span class="ui-dish__product">{{ a.name }}</span>
            <span
              v-if="a.amount"
              class="ui-dish__amount"
            >{{ a.amount }} <small
              v-if="a.original"
            >{{ t("widgets.dish.original") }}</small></span>
          </div>
        </li>
      </ul>
      <div class="ui-dish__bar">
        <button class="mod-cta ui-dish__cart" @click="cart">{{ t("widgets.dish.toList") }}</button>
        <button class="ui-dish__edit" @click="edit">{{ t("widgets.dish.edit") }}</button>
        <button v-if="d.link" class="ui-dish__note" @click="open">📄 {{ noteName(d.link) }}</button>
        <button
          class="ui-dish__delete"
          :title="t('common.actions.delete')"
          @click="remove"
        >🗑</button>
      </div>
      <div v-if="d.link" ref="steps" class="ui-dish__steps markdown-rendered" />
    </div>
  </UiWindow>
</template>
