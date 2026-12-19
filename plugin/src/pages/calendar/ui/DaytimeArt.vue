<!-- Illustrations for the three times of day. -->
<script setup>
defineProps({ time: { type: String, required: true } });
</script>

<template>
  <svg
    v-if="time === 'evening' || time === 'day'"
    class="ui-cal__daytime-art"
    viewBox="0 0 120 80"
    preserveAspectRatio="xMaxYMax meet"
    aria-hidden="true"
    focusable="false"
  >
    <g>
      <ellipse
        cx="93"
        cy="48"
        rx="34"
        ry="33"
        class="ui-cal__daytime-art-glow"
      />
      <g v-if="time === 'day'">
        <circle
          class="ui-cal__daytime-art-sun"
          cx="47"
          cy="37"
          r="17"
        />
        <g class="ui-cal__daytime-art-clouds">
          <path d="M65 43q2-3 8-3q6-5 13-1q6 0 9 4q-7 2-30 0" />
          <path d="M9 52q4-3 8-3q5-4 10-1q5 0 7 4q-6 2-25 0" />
        </g>
      </g>
      <g v-else transform="translate(-50 2)">
        <path
          class="ui-cal__daytime-art-moon"
          d="M84 13a23 23 0 1 0 24 33A21 21 0 0 1 84 13Z"
        />
        <g class="ui-cal__daytime-art-stars">
          <circle cx="66" cy="16" r="1.4" />
          <circle cx="103" cy="15" r="1.1" />
          <circle cx="109" cy="29" r="1.6" />
          <circle cx="63" cy="28" r=".9" />
        </g>
      </g>
      <path class="ui-cal__daytime-art-hill" d="M53 80q22-18 46-16l21-7v23Z" />
      <path
        class="ui-cal__daytime-art-hill ui-cal__daytime-art-hill--near"
        d="M78 80l12-12-2-5 6 2 4-5 9 5 13-2v17Z"
      />
    </g>
  </svg>
  <div
    v-else
    class="ui-cal__daytime-art ui-cal__daytime-art--morning"
    aria-hidden="true"
  />
</template>
