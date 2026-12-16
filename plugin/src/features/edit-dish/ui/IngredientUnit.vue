<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { amountUnitLabel, DishContract } from "#/entities/dish/index.js";

const unit = defineModel({ type: String, default: "" });
</script>

<template>
  <select v-model="unit" class="dropdown" :aria-label="tr('planning.recipes.unitLabel')">
    <option value="">—</option>
    <option v-for="key in DishContract.UNITS" :key="key" :value="key">
      {{ amountUnitLabel(key) }}
    </option>
  </select>
</template>
