<!-- A journal entry's window, new or edit (opened by the journal window's + Entry and ✏️,
     pages/projects/JournalWindow): new asks what it is about (the project, a stage, a task of a
     stage), edit keeps that and asks When instead; both a title, a text and a note to link. The
     entry belongs to the project it is added in (its owner). Nothing written (no title, text or
     note): a notice, the window stays. Resolves true once addNote / editNote wrote -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { ProjectJournalContract } from "../../contract/journal.js";
import { useProjectStore } from "#/entities/project/index.js";
import { computed, reactive } from "vue";
import UiWindow from "#/shared/ui/UiWindow/index.vue";
import UiField from "#/shared/ui/UiField/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiFieldPick from "#/shared/ui/UiFieldPick/index.vue";
import { filled, useWrite } from "#/shared/ui/Window/index.ts";
import { pickNotePath } from "../pickNotePath.js";
import { addNote, editNote } from "../../operation/journal.js";
import { useTaskStore } from "#/entities/task/index.js";

const projectStore = useProjectStore();
const taskStore = useTaskStore();

const props = defineProps({
  project: { type: Number, required: true },
  entry: { type: Object, default: null },   // edit: the entry ({ id, title, text, link, at })
});
const emit = defineEmits(["done"]);

// the project, its stages, their tasks: { label, value: "kind:id" }
function about(key) {
  const p = projectStore.projects?.get(key);
  const stages = p?.stages ?? [];
  const name = id => taskStore.records.get(id)?.name ?? id;

  return [
    { label: tr("planning.projects.projectContext", { name: p?.name ?? key }),
      value: `project:${key}` },
    ...stages.map((s, i) =>
      ({ label: tr("planning.projects.stageContext", {
        number: String(i + 1).padStart(2, "0"), name: s.name,
      }), value: `stage:${s.id}` })),
    ...[...new Set(stages.flatMap(s => s.tasks ?? []))]
      .map(id => ({ label: tr("planning.projects.taskContext", { name: name(id) }),
        value: `task:${id}` })),
  ];
}

const { entry } = props;
const choices = entry ? [] : about(props.project);
const before = entry && {
  title: entry.title ?? "", text: entry.text ?? "", link: entry.link ?? "", at: entry.at ?? "",
};
const v = reactive(before
  ? { ...before }
  : { about: `project:${props.project}`, title: "", text: "", link: "" });
const ready = computed(() => !entry || filled(v.at));
const { busy, run } = useWrite(emit);

const save = () => run(async () => {
  if (!ProjectJournalContract.hasContent(v))
    return void say(ProjectJournalContract.emptyEntryMessage);
  const note = { title: v.title.trim(), text: v.text ?? "", link: v.link ?? "" };

  if (entry) return editNote(entry.id, { ...note, at: v.at }, before);
  const [kind, id] = v.about.split(":");

  return addNote({ ...note, owner: { kind: "project", id: props.project },
    target: { kind, id: Number(id) } });
});
</script>

<template>
  <UiWindow
    :title="entry ? tr('planning.projects.editEntry') : tr('planning.projects.newEntry')"
    :submit="entry ? tr('common.actions.save') : tr('common.actions.add')"
    :ready="ready"
    :busy="busy"
    @submit="save"
  >
    <UiField v-if="!entry" :name="tr('planning.projects.about')">
      <select v-model="v.about" class="dropdown">
        <option v-for="c in choices" :key="c.value" :value="c.value">{{ c.label }}</option>
      </select>
    </UiField>
    <UiField :name="tr('common.fields.title')">
      <UiFieldText v-model="v.title" :placeholder="tr('planning.projects.emptyHeading')" />
    </UiField>
    <UiField :name="tr('planning.projects.text')">
      <UiFieldText v-model="v.text" type="lines" :placeholder="tr('planning.projects.entryText')" />
    </UiField>
    <UiField :name="tr('common.fields.note')">
      <UiFieldPick v-model="v.link" :pick="pickNotePath" />
    </UiField>
    <UiField v-if="entry" :name="tr('planning.projects.when')">
      <UiFieldText v-model="v.at" placeholder="YYYY-MM-DDTHH:mm" />
    </UiField>
  </UiWindow>
</template>
