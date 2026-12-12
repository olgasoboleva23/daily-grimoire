<!-- ✦ New link (opened by a project page's + link): a title (empty: the URL) and a URL, Add greyed
     until the URL. Resolves true once addLink wrote; not a web address: its notice, the window
     stays -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import { filled, useWrite } from "#/shared/ui/Window/index.ts";
import { addLink } from "#/entities/project/index.js";

const props = defineProps({ project: { type: Number, required: true } });
const emit = defineEmits(["done"]);

const v = reactive({ title: "", url: "" });
const ready = computed(() => filled(v.url));
const { busy, run } = useWrite(emit);
</script>

<template>
  <UiWindow
    :title="tr('planning.projects.newLink')"
    :submit="tr('common.actions.add')"
    :ready="ready"
    :busy="busy"
    @submit="run(() => addLink(props.project, v))"
  >
    <UiField :name="tr('common.fields.title')">
      <UiFieldText v-model="v.title" :placeholder="tr('planning.projects.whatItIs')" />
    </UiField>
    <UiField :name="tr('common.fields.url')">
      <UiFieldText v-model="v.url" placeholder="https://…" />
    </UiField>
  </UiWindow>
</template>
