<!-- Page and window fields. Text in table cells stays one line on disk. -->
<script setup>
import { computed, inject, onMounted, ref } from "vue";
import { vSoftWrap } from "../softWrap.js";

const props = defineProps({
  modelValue: { type: [String, Number], default: null },
  type: { type: String, default: "text" },
  kind: { type: String, default: null },   // page: field | inline; windows use their field row
  placeholder: { type: String, default: "" },
  readonly: Boolean,
});
const emit = defineEmits(["update:modelValue"]);
const model = computed({
  get: () => props.modelValue ?? "",
  set(value) {
    if (!props.kind && props.type !== "lines" && typeof value === "string") value = value.trim();
    if (!props.kind && props.type === "number") value = value === "" ? null : Number(value);
    emit("update:modelValue", value);
  },
});
const field = ref(null);
const inCell = inject("inField", null) === "cell";
const wraps = computed(() => props.type === "text" && (inCell || props.kind === "inline"));
const classes = computed(() => props.kind
  ? ["ui-input", `ui-input--${props.kind}`] : "ui-field-text__input");
const focusFirst = inject("focusFirst", null);
onMounted(() => {
  if (field.value && !props.kind && !["lines", "color"].includes(props.type))
    focusFirst?.(field.value);
});

function commit(event) {
  if (props.kind !== "inline" || event.isComposing) return;
  event.preventDefault();
  event.currentTarget.blur();
}

function trimField(event) {
  if (!props.kind && props.type === "text") event.target.value = event.target.value.trim();
}
</script>

<template>
  <textarea
    v-if="wraps"
    ref="field"
    v-model="model"
    v-soft-wrap="model"
    :class="classes"
    :placeholder="placeholder"
    :readonly="readonly"
    rows="1"
    @change="trimField"
    @keydown.enter="commit"
  />
  <textarea
    v-else-if="type === 'lines'"
    v-model="model"
    class="ui-field-text__textarea"
    :placeholder="placeholder"
    :readonly="readonly"
    rows="4"
  />
  <input
    v-else
    ref="field"
    v-model="model"
    :class="type === 'color' ? null : classes"
    :type="type"
    :placeholder="placeholder"
    :readonly="readonly"
    @change="trimField"
  >
</template>
