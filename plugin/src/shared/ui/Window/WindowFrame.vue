<script setup>
import { t } from "#/shared/i18n/index.js";
import { onMounted, provide, ref } from "vue";
import { Scope } from "obsidian";
import { app } from "#/shared/host/index.js";
import UiButton from "../UiButton/index.vue";
import { WINDOW, enterKey } from "./index.ts";

const props = defineProps({
  target: { type: Object, required: true },
  owner: { type: Object, required: true },
  content: { type: [Object, Function], required: true },
  fields: { type: Object, required: true },
});
const emit = defineEmits(["done"]);
const panel = ref(null), title = ref(""), frameClass = ref("");
const inTab = props.target !== props.target.ownerDocument.body;
let submit;

provide(WINDOW, {
  setTitle: text => { title.value = text; },
  onEnter: callback => { submit = callback; },
  addClass: name => { frameClass.value = name; },
  owner: props.owner,
  close: () => emit("done", null),
});

onMounted(() => {
  if (!inTab && app?.keymap) {
    // Host pickers push their own scope above ours. Keep Escape working after a field disappears.
    const scope = new Scope();
    scope.register([], "Escape", event => {
      event.preventDefault();
      event.stopPropagation();
      emit("done", null);
      return false;
    });
    app.keymap.pushScope(scope);
    props.owner.register(() => app.keymap.popScope(scope));
  }

  if (!panel.value.contains(props.target.ownerDocument.activeElement))
    panel.value.focus({ preventScroll: true });
});

function keydown(event) {
  if (event.defaultPrevented || event.isComposing) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    emit("done", null);
  } else if (event.key === "Enter" && !event.ctrlKey && !event.metaKey && !event.altKey &&
    !event.shiftKey && !event.target.matches("button, select, a[href], [contenteditable=true]")) {
    enterKey(event, submit);
  } else if (event.key === "Tab") {
    // The focusable fields depend on the form, its active tab and its current validation.
    const controls = "button, input, textarea, select, a[href], [tabindex]";
    const fields = [...panel.value.querySelectorAll(controls)]
      .filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
    const first = fields[0], last = fields.at(-1);

    if (event.target === panel.value || event.target === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
}
</script>

<template>
  <Teleport :to="target">
    <div
      class="ui-window__layer"
      :class="{ 'ui-window__layer--tab': inTab }"
      @click.self="emit('done', null)"
    >
      <section
        ref="panel"
        class="ui-window"
        :class="frameClass"
        role="dialog"
        :aria-modal="inTab ? undefined : true"
        :aria-label="title"
        tabindex="-1"
        @keydown="keydown"
      >
        <header class="ui-window__header">
          <h2 class="ui-window__title">{{ title }}</h2>
          <UiButton
            kind="text"
            class="ui-window__close"
            :title="t('common.actions.close')"
            @click="emit('done', null)"
          >×</UiButton>
        </header>
        <component :is="content" v-bind="fields" @done="emit('done', $event)" />
      </section>
    </div>
  </Teleport>
</template>
