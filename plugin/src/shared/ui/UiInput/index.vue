<!-- A text field (block ui-input): v-model is its text (a number field gives a number). Its
     look is its kind: field (a finger's height on the pink paper: the weight's), inline (bare, in
     a table's row: a course's day note). Other attributes (name, @change…) go to the input -->
<script setup>
import { vSoftWrap } from "../softWrap.js";

defineProps({
  kind: { type: String, default: "field" },   // field | inline
  type: { type: String, default: "text" },
  placeholder: { type: String, default: "" },
});
const value = defineModel({ type: [String, Number], default: "" });

function commit(event) {
  if (event.isComposing) return;
  event.preventDefault();
  event.currentTarget.blur();
}
</script>

<template>
  <textarea
    v-if="kind === 'inline' && type === 'text'"
    v-model="value"
    v-soft-wrap="value"
    class="ui-input ui-input--inline"
    :placeholder="placeholder"
    rows="1"
    @keydown.enter="commit"
  />
  <input
    v-else
    v-model="value"
    :class="['ui-input', `ui-input--${kind}`]"
    :type="type"
    :placeholder="placeholder"
  >
</template>
