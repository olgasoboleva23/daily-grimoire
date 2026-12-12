<!-- ✦ New watch item / New read item / New game (the commands of the same names): Title, a Type
     (watch, read) or a Genre (game), the Status (its first lit), a Rating 1–10 (optional: rated
     later). Create greyed until a title, a status and a type. Resolves the new note's file
     (createDoc, in `dir`); the command opens it -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import { filled, useWrite } from "#/shared/ui/Window/index.ts";
import { createDoc } from "../../operation/doc.js";
import { KINDS } from "../../contract/kind.js";

const props = defineProps({
  kind: { type: String, required: true },   // watch, read, game
  dir: { type: String, required: true },
});
const emit = defineEmits(["done"]);

const kind = KINDS[props.kind];
const RATINGS = Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), value: i + 1 }));
const v = reactive({
  title: "", media_type: null, genre: null, status: kind.statuses[0].value, rating: null,
});
const ready = computed(() =>
  filled(v.title) && filled(v.status) && (!kind.types || filled(v.media_type)));
const { busy, run } = useWrite(emit);
</script>

<template>
  <UiWindow
    :title="`✦ ${kind.name}`"
    :submit="t('common.actions.create')"
    :ready="ready"
    :busy="busy"
    @submit="run(() => createDoc(kind, v, props.dir))"
  >
    <UiField :name="t('common.fields.title')">
      <UiFieldText v-model="v.title" :placeholder="t('common.fields.titleHint')" />
    </UiField>
    <UiField v-if="kind.types" :name="t('common.fields.type')">
      <UiFieldChoice v-model="v.media_type" :choices="kind.types" />
    </UiField>
    <UiField v-else :name="t('widgets.collection.genre')">
      <UiFieldText v-model="v.genre" :placeholder="t('common.fields.optional')" />
    </UiField>
    <UiField :name="t('common.fields.status')">
      <UiFieldChoice v-model="v.status" :choices="kind.statuses" />
    </UiField>
    <UiField :name="t('widgets.collection.rating')">
      <UiFieldChoice v-model="v.rating" :choices="RATINGS" />
    </UiField>
  </UiWindow>
</template>
