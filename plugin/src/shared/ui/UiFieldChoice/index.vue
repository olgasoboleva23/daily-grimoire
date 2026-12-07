<!-- A window's choice of a few (block ui-field-choice, one per button): a button a choice
     ({ label, value, img? }), the chosen one lit (Obsidian's mod-cta), its label as its tip; `img`
     (a URL: a sticker) shows instead of the label. v-model: the chosen value. Its look:
     index.scss -->
<script setup>
import { computed, shallowRef } from "vue";

const props = defineProps({
  modelValue: { type: [String, Number, Boolean], default: null },
  choices: { type: Array, required: true },
  previewImages: Boolean,
  grouped: Boolean,
  label: { type: String, default: undefined },
});
defineEmits(["update:modelValue"]);
const hovered = shallowRef(null), focused = shallowRef(null);
const selected = computed(() => props.choices.find(c => c.value === props.modelValue));
const preview = computed(() => hovered.value ?? focused.value ?? selected.value);
const showPreview = computed(() => props.previewImages && props.choices.some(c => c.img));
</script>

<template>
  <div
    v-if="grouped"
    class="ui-field-choice__group"
    role="group"
    :aria-label="label"
  >
    <button
      v-for="c in choices"
      :key="c.value"
      type="button"
      :aria-label="c.label"
      :title="c.label"
      :aria-pressed="modelValue === c.value"
      @click="$emit('update:modelValue', c.value)"
    >{{ c.icon ?? c.label }}</button>
  </div>
  <template v-else>
    <button
      v-for="(c, i) in choices"
      :key="i"
      class="ui-field-choice"
      :class="{ 'mod-cta': c.value === modelValue }"
      :title="showPreview && c.img ? undefined : c.label"
      :aria-label="c.img ? c.label : undefined"
      @pointerenter="showPreview && (hovered = c)"
      @pointerleave="hovered = null"
      @focus="showPreview && $event.target.matches(':focus-visible') && (focused = c)"
      @blur="focused = null"
      @click="$emit('update:modelValue', c.value)"
    >
      <img
        v-if="c.img"
        class="ui-field-choice__img"
        :src="c.img"
        alt=""
      >
      <template v-else>{{ c.label }}</template>
    </button>
    <div v-if="showPreview" class="ui-field-choice__preview ui-row ui-gap-l" aria-hidden="true">
      <template v-if="preview?.img">
        <img :src="preview.img" alt="">
        <span>{{ preview.label }}</span>
      </template>
    </div>
  </template>
</template>
