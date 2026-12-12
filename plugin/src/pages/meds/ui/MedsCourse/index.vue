<!-- A medication course (block ui-meds), a stored course, in three cards: Приём (the
     doses by time of day and meal), Заметки (the course's notes as Markdown, when it has some),
     Курс: the counts and the course's progress, today's doses by anchor as chips, the course's
     grid (a mark per day and medicine, a note per day typed into the last column), the legend
     (the codes, the times of day, the marks); ✎ edits the course in its window. A mark goes
     round ☐ → ✅ → ❌ on a click (UiCheckbox, with its sound): the cell changes at once, the
     record is written, and the page is drawn again from it -->
<script setup>
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { computed, reactive, shallowReactive } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiCard from "#/shared/ui/UiCard/index.vue";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiFieldText from "#/shared/ui/UiFieldText/index.vue";
import UiTable from "#/shared/ui/UiTable/index.vue";
import {
  markDose, openEditCourse, setCourseArchived, setDayNote,
} from "#/entities/course/index.js";
import * as meds from "../../lib/meds.js";
import { MedsSheet } from "../../model/medsSheet.js";
import { playMark } from "#/shared/lib/sounds.js";

const props = defineProps({
  id: { type: Number, required: true },
  course: { type: Object, required: true },
  today: { type: String, required: true },
});
const pending = shallowReactive(new Map());
const sheet = computed(() => reactive(new MedsSheet(props.course, props.today, pending)));
const groups = computed(() => sheet.value.today);
const notes = computed(() => props.course.record.notes);
// the legend under the grid: the codes' medicines, the times of day in use
const codes = computed(() => [...new Map(sheet.value.columns.map(c => [c.code, c.name]))]);
const times = computed(() =>
  [...new Set(sheet.value.columns.map(c => c.time).filter(Boolean))].map(t => meds.TIMES[t]));
// the grid's columns: the date, a medicine (its code and time) each, the day's note
const columns = computed(() => [
  { key: "label", label: t("widgets.meds.date"), class: "ui-meds__date" },
  ...sheet.value.columns.map((c, col) => ({
    key: `m${col}`, label: c.code + c.time, align: "center", col,
    tip: `${c.name}, ${meds.TIMES[c.time]}`,
  })),
  { key: "note", label: t("common.fields.notes"), class: "ui-meds__note" },
]);

// a cell shown at once, then written; a write that fails, or a course deleted meanwhile, puts it
// back and says so
async function write(save, undo) {
  try {
    if (await save()) return;
    undo?.();
  } catch (e) {
    console.error(e);
    undo?.();
    say(t("widgets.meds.saveFailed", { error: e.message }));
  }
}

function toggle(row, col) {
  const cell = row.marks[col], courseId = props.id;
  const key = `${row.date}:${cell.key}`, queued = pending.get(key);
  const beforeMark = queued?.mark ?? cell.mark;
  const mark = meds.next(beforeMark), previous = queued?.saved ?? Promise.resolve(cell);
  // Rapid clicks on a new dose wait for its SQLite ID. The chip and grid share this queue.
  const saved = previous.then(before => before && before.mark === beforeMark
    && markDose(courseId, row.date, cell.key, mark, before)).catch(error => {
    console.error(error);
    say(t("widgets.meds.saveFailed", { error: error.message }));
    return false;
  });

  pending.set(key, { mark, saved });
  void saved.finally(() => {
    if (pending.get(key)?.saved === saved) pending.delete(key);
  });
  return mark;
}

function toggleToday(col) {
  const row = sheet.value.rows[sheet.value.todayIndex];

  playMark(toggle(row, col));
}

// the day's note, typed into the last column
const note = (r, el) => {
  const was = r.note;

  r.note = el.value.trim();
  return write(() => setDayNote(props.id, r.date, r.note, r.noteId), () => {
    r.note = was;
    el.value = was;
  });
};
</script>

<template>
  <div class="ui-meds">
    <UiCard :title="t('widgets.meds.intake')">
      <div v-for="line in sheet.intake" :key="line" class="ui-meds__intake">{{ line }}</div>
    </UiCard>
    <UiCard v-if="notes" :title="t('common.fields.notes')">
      <div class="ui-meds__notes">{{ notes }}</div>
    </UiCard>
    <UiCard :title="t('widgets.meds.course')">
      <template #button>
        <UiButton
          kind="add"
          :title="t('widgets.meds.edit')"
          class="ui-card__add"
          @click="openEditCourse(id)"
        ><span class="ui-pencil">✎</span></UiButton>
        <UiButton
          kind="add"
          :title="course.archived ? t('widgets.meds.restore') : t('widgets.meds.archiveCourse')"
          class="ui-card__add"
          @click="write(() => setCourseArchived(id, !course.archived))"
        >{{ course.archived ? "↩️" : "🗃️" }}</UiButton>
      </template>
      <div class="ui-meds__sum">
        {{ t("widgets.cycle.day") }} {{ sheet.day }} {{ t("widgets.meds.of") }} {{ sheet.days }}
        {{ t("widgets.meds.takenCount") }} {{ sheet.taken }}
        {{ t("widgets.meds.of") }} {{ sheet.due }}
      </div>
      <div class="ui-meds__bar">
        <span
          class="ui-meds__bar-fill"
          :style="{ width: `${Math.min(100, 100 * sheet.day / (sheet.days || 1))}%` }"
        />
      </div>
      <div v-if="groups" class="ui-meds__today ui-col ui-gap-m">
        <div v-for="g in groups" :key="g.label" class="ui-meds__zone">
          <div class="ui-meds__zone-label">
            <b v-if="g === groups[0]">{{ t("common.dates.today") }}</b> {{ g.label }}
          </div>
          <div class="ui-flex ui-wrap ui-gap-m">
            <button
              v-for="i in g.items"
              :key="i.col"
              class="ui-meds__chip"
              :data-mark="i.mark"
              @click="toggleToday(i.col)"
            ><UiCheckbox :mark="i.mark" static />{{ i.name }}</button>
          </div>
        </div>
      </div>
      <UiTable
        class="ui-meds__grid"
        sticky-header
        sticky-first-column
        :columns="columns"
        :rows="sheet.rows"
        :row-key="r => r.date"
        :row-class="r => `ui-meds__row--${r.when}`"
      >
        <template #cell="{ row, col }">
          <template v-if="col.key === 'label'">{{ row.label }}</template>
          <UiFieldText
            v-else-if="col.key === 'note'"
            kind="inline"
            class="ui-meds__note-input"
            :model-value="row.note"
            placeholder="…"
            @change="note(row, $event.target)"
          />
          <UiCheckbox
            v-else-if="row.marks[col.col]"
            class="ui-meds__tick"
            :mark="row.marks[col.col].mark"
            @tick="toggle(row, col.col)"
          />
        </template>
      </UiTable>
      <div class="ui-meds__legend ui-center ui-wrap ui-gap-xl">
        <span v-for="[code, name] in codes" :key="code"><b>{{ code }}</b> {{ name }}</span>
        <span v-for="time in times" :key="time">{{ time }}</span>
      </div>
      <div class="ui-meds__legend ui-center ui-wrap ui-gap-xl">
        <span><UiCheckbox mark="☐" size="s" static /> {{ t("widgets.meds.unmarked") }}</span>
        <span><UiCheckbox mark="✅" size="s" static /> {{ t("widgets.meds.taken") }}</span>
        <span><UiCheckbox mark="❌" size="s" static /> {{ t("widgets.meds.skipped") }}</span>
      </div>
    </UiCard>
  </div>
</template>
