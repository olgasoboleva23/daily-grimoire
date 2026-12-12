<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { amountUnitLabel, UNITS } from "#/entities/dish/index.js";

const unit = defineModel({ type: String, default: "" });
</script>

<template>
  <select v-model="unit" class="dropdown" :aria-label="tr('planning.recipes.unitLabel')">
    <option value="">—</option>
    <option v-for="key in UNITS" :key="key" :value="key">{{ amountUnitLabel(key) }}</option>
  </select>
</template>
