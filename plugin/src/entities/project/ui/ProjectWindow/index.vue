<!-- A project's window, new or edit (opened by open.js): Name, Description, Cover (a local
     picture, imported by the write), then Status (new: Active lit) or whether the project shows
     in the calendar's Projects tab (edit). Create / Save greyed until a name. New resolves the
     new project's key (newProject), edit true (editProject, against `before`: the project as it
     was on disk when the window opened) -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldChoice from "#/shared/ui/UiFieldChoice/index.vue";
import { filled, useWrite } from "#/shared/ui/Window/index.ts";
import { editProject, newProject } from "../../operation/project.js";

const props = defineProps({
  project: { type: Number, default: null },   // edit: its key
  before: { type: Object, default: null },    // edit: the project read from disk
});
const emit = defineEmits(["done"]);

const statuses = ["idea", "active", "paused", "done"]
  .map(s => ({ label: tr(`planning.projects.status.${s}`), value: s }));

const editing = !!props.project;
const v = reactive(editing
  ? { name: props.before.name, description: props.before.description ?? "", cover: null,
    showInCalendar: props.before.showInCalendar !== false }
  : { name: "", description: "", cover: null, status: "active" });
const ready = computed(() => filled(v.name));
const { busy, run } = useWrite(emit);

const save = () => run(() => editing
  ? editProject(props.project, v, props.before)
  : newProject(v));
</script>

<template>
  <UiWindow
    :title="editing ? tr('planning.projects.editProjectTitle') : tr('planning.projects.newProject')"
    :submit="editing ? tr('common.actions.save') : tr('common.actions.create')"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <UiField :name="tr('common.fields.name')">
      <UiFieldText v-model="v.name" :placeholder="tr('planning.projects.whatItIs')" />
    </UiField>
    <UiField :name="tr('planning.projects.description')">
      <UiFieldText
        v-model="v.description"
        type="lines"
        :placeholder="tr('planning.projects.shortDescription')"
      />
    </UiField>
    <UiField :name="tr('planning.projects.cover')">
      <input
        type="file"
        class="ui-field__upload"
        accept="image/*,.heic,.heif,.tif,.tiff"
        :aria-label="tr('planning.projects.cover')"
        @change="v.cover = $event.target.files?.[0] ?? null"
      >
    </UiField>
    <UiField
      v-if="editing"
      :name="tr('planning.projects.showInCalendar')"
      :description="tr('planning.projects.scheduledTasksStay')"
      toggle
    >
      <input
        v-model="v.showInCalendar"
        type="checkbox"
        :aria-label="tr('planning.projects.showInCalendar')"
      >
    </UiField>
    <UiField v-else :name="tr('common.fields.status')">
      <UiFieldChoice v-model="v.status" :choices="statuses" />
    </UiField>
  </UiWindow>
</template>
