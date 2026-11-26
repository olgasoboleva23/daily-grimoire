// Render a card with the same slots and loaded data that UiWidget supplies in Obsidian.
import "./dom.mjs";
import { h } from "vue";
import { mount } from "@vue/test-utils";
import UiCard from "#/shared/ui/UiCard/index.vue";

export function mountCard(component, data, provide = {}) {
  const frame = {
    inheritAttrs: false,
    props: ["card"],
    setup(props, { slots }) {
      const body = () => slots.default?.({ data });
      return () => props.card
        ? h(UiCard, props.card, { default: body, button: slots.button })
        : h("div", body());
    },
  };
  return mount(component, { global: { provide, stubs: { UiWidget: frame } } });
}
