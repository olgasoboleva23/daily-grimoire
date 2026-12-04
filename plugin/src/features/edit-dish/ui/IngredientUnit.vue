<script setup>
import { amountUnits, UNITS } from "#/entities/dish/index.js";

const unit = defineModel({ type: String, default: "" });
</script>

<template>
  <select v-model="unit" class="dropdown" aria-label="Единица измерения">
    <option value="">—</option>
    <option v-for="key in UNITS" :key="key" :value="key">{{ amountUnits[key][0] }}</option>
  </select>
</template>
