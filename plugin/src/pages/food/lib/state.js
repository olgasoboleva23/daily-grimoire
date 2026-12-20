// The selected Food tab and the dish type filter saved in this Obsidian leaf.
export function readState(saved) {
  const course = saved?.course;

  return {
    tab: ["recipes", "planning"].includes(saved?.tab) ? saved.tab : "diary",
    course: typeof course === "string" && course ? course : "all",
  };
}
