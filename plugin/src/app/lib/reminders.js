// The daily summary and timed notifications shown by the desktop app.
// Today's notifications from open tasks due today. A goal task fires at the
// goal's remind time with its plan; a task with "HH:MM" in its text fires
// 30 minutes before. Sorted by time.
export const reminders = function (tasks, goals) {
  const out = [];

  for (const t of tasks) {
    const goal = t.goal && goals.find(g => g.key === t.goal);

    if (goal) {
      out.push({ at: goal.remind, title: goal.name, body: goal.plan || goal.min || goal.name });
      continue;
    }

    const m = t.text.match(/(?:^|\s)(\d{1,2}):(\d{2})(?!\d)/);

    if (!m) continue;
    const mins = Math.max(0, Number(m[1]) * 60 + Number(m[2]) - 30);
    const two = n => String(n).padStart(2, "0");
    const at = `${two(Math.floor(mins / 60))}:${two(mins % 60)}`;
    out.push({ at, title: "In 30 minutes", body: t.text.replace(/#[^\s]+/g, "").trim() });
  }

  return out.sort((a, b) => a.at.localeCompare(b.at));
};

export const dayCounts = (tasks, today) => ({
  due: tasks.filter(t => t.isOpen && t.date === today).length,
  overdue: tasks.filter(t => t.isOverdue(today)).length,
});
