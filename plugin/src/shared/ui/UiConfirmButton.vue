<!-- A second press on this button within three seconds confirms the action. -->
<script setup>
import { onBeforeUnmount, ref } from "vue";
import UiButton from "./UiButton/index.vue";

const props = defineProps({
  title: { type: String, required: true },
  prompt: { type: String, default: null },
  armedClass: { type: String, default: null },
});
const emit = defineEmits(["confirm"]);
const armed = ref(false);
let timer;

function reset() {
  clearTimeout(timer);
  armed.value = false;
}

function click(event) {
  if (props.prompt && !armed.value) {
    armed.value = true;
    timer = setTimeout(reset, 3000);
    return;
  }

  reset();
  emit("confirm", event);
}

onBeforeUnmount(reset);
</script>

<template>
  <UiButton
    :class="armed && armedClass"
    :title="armed ? prompt : title"
    @blur="reset"
    @click="click"
  >
    <slot :armed="armed" />
  </UiButton>
</template>
