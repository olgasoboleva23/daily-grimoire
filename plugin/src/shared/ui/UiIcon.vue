<script setup>
import { t } from "#/shared/i18n/index.js";

const labels = { skipped: t("app.status.skipped"), overdue: t("app.status.overdue") };
defineProps({
  name: {
    type: String, required: true,
    validator: name => ["done", "skipped", "overdue", "info"].includes(name),
  },
});
</script>

<template>
  <span v-if="name === 'done'" class="ui-done-mark">✓</span>
  <svg
    v-else-if="name === 'info'"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 7.5v.4" />
  </svg>
  <svg
    v-else
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#887f93"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    role="img"
    :aria-label="labels[name]"
  >
    <title>{{ labels[name] }}</title>
    <rect
      x="2.5"
      y="2.5"
      width="19"
      height="19"
      rx="4"
    />
    <path d="M8 12h8" stroke="#d45656" stroke-width="2.5" />
  </svg>
</template>
