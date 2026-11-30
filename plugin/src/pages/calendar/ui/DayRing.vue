<script setup>
defineProps({
  done: { type: Number, required: true },
  total: { type: Number, required: true },
});
</script>

<template>
  <svg class="ui-cal__ring" viewBox="0 0 20 20" aria-hidden="true">
    <circle
      class="ui-cal__ring-track"
      cx="10"
      cy="10"
      r="8"
    />
    <circle
      class="ui-cal__ring-fill"
      cx="10"
      cy="10"
      r="8"
      pathLength="100"
      :stroke-dasharray="`${total ? 100 * done / total : 0} 100`"
      transform="rotate(-90 10 10)"
    />
  </svg>
</template>
