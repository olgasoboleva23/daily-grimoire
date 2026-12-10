<script setup>
function collapse(el, done) {
  const completed = el.matches("[data-completed-at]") ? el : el.querySelector("[data-completed-at]");
  const recent = completed && Date.now() - Number(completed.dataset.completedAt) < 2000;

  if (!recent || !el.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    done();
    return;
  }
  const height = el.getBoundingClientRect().height;

  el.inert = true;
  el.style.overflow = "hidden";
  el.style.boxSizing = "border-box";
  el.style.minHeight = "0";
  el.animate([
    { height: `${height}px`, opacity: 1 },
    { opacity: 0, offset: 0.7 },
    { height: "0px", opacity: 0, paddingBlock: "0px", marginBlock: "0px", borderBlockWidth: "0px" },
  ], { duration: 350, easing: "ease", fill: "forwards" }).finished.then(done, done);
}
</script>

<template>
  <TransitionGroup :css="false" @leave="collapse">
    <slot />
  </TransitionGroup>
</template>
