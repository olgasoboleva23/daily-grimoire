<!-- the week's balance: one bar of the week's tasks split by area (the six of the areas list),
     each piece labelled with its icon and done / all, the done part brighter; an area with none
     this week a grey icon after it. A piece: only that area's tasks; again: all -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { vTip } from "#/shared/ui/tooltip.js";
import { computed, inject } from "vue";

const view = inject("calendar");
const state = view.state;

const balance = computed(() => {
  const { settingsStore: { areas }, everything, model } = view.ctx;
  const b = (everything ?? model).balance(areas.map(a => a.key));
  const name = key => areas.find(a => a.key === key).label;
  const icon = key => areas.find(a => a.key === key).icon;
  const color = key => areas.find(a => a.key === key).color ?? "transparent";

  return {
    pieces: b.filter(x => x.planned).map(x => ({
      on: x.area === state.area, area: x.area,
      style: `flex: ${x.planned}; --area: ${color(x.area)}`,
      icon: icon(x.area),
      title: tr("planning.calendar.areaProgress", {
        area: name(x.area), done: x.done, total: x.planned,
      }),
      count: `${x.done}/${x.planned}`,
      fill: `width: ${Math.round(x.done / x.planned * 100)}%`,
    })),
    none: b.filter(x => !x.planned)
      .map(x => ({
        icon: icon(x.area), title: tr("planning.calendar.areaEmpty", { area: name(x.area) }),
      })),
  };
});

const pickArea = a => { state.area = a === state.area ? null : a; };
</script>

<template>
  <div class="ui-cal__balance" data-part="header">
    <div
      class="ui-cal__balance-bar ui-grow ui-flex ui-gap-2xs"
      :class="{ 'ui-cal__balance-bar--picked': !!state.area }"
    >
      <div
        v-for="p in balance.pieces"
        :key="p.area"
        v-tip="p.title"
        :class="['ui-cal__area', { 'ui-cal__area--on': p.on }]"
        :data-area="p.area"
        :style="p.style"
        @click="pickArea(p.area)"
      >
        <span class="ui-cal__area-label">{{ p.icon }} {{ p.count }}</span>
        <b class="ui-cal__area-track"><i class="ui-cal__area-fill" :style="p.fill" /></b>
      </div>
    </div>
    <div
      v-if="balance.none.length"
      v-tip="tr('planning.calendar.nothingWeek')"
      class="ui-cal__balance-none ui-flex ui-gap-2xs"
    >
      <span v-for="x in balance.none" :key="x.title" v-tip="x.title">{{ x.icon }}</span>
    </div>
  </div>
</template>
