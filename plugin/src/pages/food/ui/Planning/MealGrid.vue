<script setup>
import { computed, ref, shallowRef } from "vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { d, t } from "#/shared/i18n/index.js";
import { addDays } from "#/shared/lib/dates.js";

const props = defineProps({
  week: { type: Object, required: true },
  dates: { type: Array, required: true },
  today: { type: String, required: true },
  picked: { type: String, default: null },
  cooked: { type: Set, required: true },
});
const emit = defineEmits(["add", "edit", "toggle", "resize", "update:picked"]);
const current = computed(() => props.dates.find(day => day === props.picked)
  ?? props.dates.find(day => day === props.today) ?? props.dates[0]);
const weekday = date => d(date, { weekday: "short", timeZone: "UTC" });
const drag = shallowRef(null);
const heads = ref([]);
const target = ref(null);
let moved = false;

function begin(event, cell) {
  if (event.button !== 0 || drag.value) return;
  moved = false;
  event.currentTarget.setPointerCapture(event.pointerId);
  drag.value = { pointer: event.pointerId, cell, x: event.clientX };
}

function track(event) {
  const start = drag.value;

  if (!start || start.pointer !== event.pointerId) return;
  if (!moved && Math.abs(start.x - event.clientX) < 4) return;
  moved = true;
  const columns = heads.value.map(el => el.getBoundingClientRect().left).sort((a, b) => a - b);
  const i = columns.findLastIndex(left => left <= event.clientX);

  target.value = props.dates[Math.max(start.cell.column, i)];
}

function finish(event) {
  if (drag.value?.pointer !== event.pointerId) return;
  const { cell } = drag.value;
  const end = target.value;

  drag.value = target.value = null;
  if (event.type === "pointerup" && end) emit("resize", cell, end);
}

function resize(cell, delta) {
  const end = addDays(cell.plan.to, delta);

  if (end >= cell.plan.from) emit("resize", cell, end);
}

function detail(cell, day) {
  if (day.status === "skipped")
    return "– " + (cell.span > 1 ? weekday(day.date) : t("food.plan.skipped"));
  const check = day.status === "eaten" ? "✓ " : "";

  if (cell.cooking) {
    if (day.date !== cell.plan.from) return check + t("food.plan.left");
    return check + t(props.cooked.has(cell.plan.id) ? "food.plan.cooked" : "food.plan.cook");
  }

  if (cell.plan.from !== cell.plan.to) return check + weekday(day.date);
  if (cell.ingredients) return check + t("food.plan.ingredients", { count: cell.ingredients });
  return check + t(`food.plan.${day.status}`);
}

function hit(event, cell) {
  const { left, width } = event.currentTarget.getBoundingClientRect();
  const i = Math.floor((event.clientX - left) * cell.span / width);

  return heads.value[0]?.offsetWidth === 0
    ? cell.days.find(day => day.date === current.value) ?? cell.days[0]
    : cell.days[Math.max(0, Math.min(cell.span - 1, i))];
}
</script>

<template>
  <div class="meal-grid">
    <div class="meal-grid__days">
      <UiButton
        v-for="date in dates"
        :key="date"
        kind="text"
        :aria-pressed="date === current"
        :class="{ 'meal-grid__today': date === today }"
        @click="$emit('update:picked', date)"
      >
        <span>{{ weekday(date) }}<strong>{{ Number(date.slice(-2)) }}</strong></span>
      </UiButton>
    </div>
    <div class="meal-grid__table">
      <div
        v-for="(date, i) in dates"
        :key="date"
        ref="heads"
        class="meal-grid__head ui-text-center"
        :class="{ 'meal-grid__today': date === today }"
        :style="{ gridColumn: i + 2, gridRow: 1 }"
      >{{ weekday(date) }}<strong>{{ Number(date.slice(-2)) }}</strong></div>
      <template v-for="({ slot, name, cells }, i) in week.rows" :key="slot.id">
        <div
          class="meal-grid__label"
          :class="{ 'meal-grid__hidden': slot.is_archived
            && !cells.some(c => c.days.some(d => d.date === current)) }"
          :style="{ gridRow: i + 2 }"
        >{{ slot.is_archived ? t('food.slots.archived', { name }) : name }}</div>
        <div
          v-for="cell in cells"
          :key="cell.date"
          class="meal-grid__cell ui-col ui-gap-m"
          :class="{
            'meal-grid__empty': !cell.plan,
            'meal-grid__done': cell.days?.every(day => day.status === 'eaten'),
            'meal-grid__skip': cell.days?.every(day => day.status === 'skipped'),
            'meal-grid__hidden': cell.date !== current
              && !cell.days?.some(day => day.date === current),
            'meal-grid__single': cell.span === 1 && cell.cooking,
            'meal-grid__compact': cell.plan && cell.span === 1 && !cell.cooking,
          }"
          :style="{ gridRow: i + 2, gridColumn: (cell.column + 2) + ' / span ' + cell.span }"
          @click="cell.plan && $emit('toggle', cell.plan, hit($event, cell))"
        >
          <UiButton
            v-if="!cell.plan"
            kind="text"
            :title="t('food.plan.add') + ' · ' + name + ' · ' + cell.date"
            @click="$emit('add', slot.id, cell.date)"
          >+</UiButton>
          <template v-else>
            <strong>{{ cell.name }}</strong>
            <div class="meal-grid__actions ui-row">
              <UiButton
                v-if="cell.marks"
                kind="text"
                tip="tap"
                :title="cell.marks"
                @click.stop
              >●</UiButton>
              <UiButton
                kind="text"
                :title="t('food.plan.edit') + ' · ' + cell.name"
                @click.stop="$emit('edit', cell, heads[0]?.offsetWidth ? cell.date : current)"
              >✎</UiButton>
            </div>
            <div class="meal-grid__segments ui-row ui-gap-xs">
              <UiButton
                v-for="day in cell.days"
                :key="day.id"
                kind="text"
                :title="cell.name + ' · ' + day.date + ' · ' + t('food.plan.' + day.status)"
                :class="['meal-grid__' + day.status, { 'meal-grid__hidden': day.date !== current }]"
                @click.stop="$emit('toggle', cell.plan, day)"
              >{{ detail(cell, day) }}</UiButton>
            </div>
            <UiButton
              v-if="!cell.archived"
              kind="text"
              class="meal-grid__grip"
              :title="t('food.plan.resize')"
              @pointerdown.stop="begin($event, cell)"
              @pointermove="track"
              @pointerup="finish"
              @lostpointercapture="finish"
              @pointercancel="finish"
              @click.stop="(!moved || !$event.detail) && $emit('resize', cell)"
              @keydown.left.prevent="resize(cell, -1)"
              @keydown.right.prevent="resize(cell, 1)"
            />
          </template>
        </div>
        <div
          v-if="target && drag?.cell.plan.slotId === slot.id"
          class="meal-grid__preview"
          :style="{ gridRow: i + 2, gridColumn:
            (drag.cell.column + 2) + ' / ' + (dates.indexOf(target) + 3) }"
        />
      </template>
    </div>
    <div class="meal-grid__legend ui-row ui-wrap ui-gap-xl">
      <span>● {{ t('food.plan.mark') }}</span>
      <span>✓ {{ t('food.plan.eaten') }}</span>
      <span>– {{ t('food.plan.skipped') }}</span>
      <span>↔ {{ t('food.plan.resize') }}</span>
    </div>
  </div>
</template>
