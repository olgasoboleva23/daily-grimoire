// Group the actual doses by medicine, including history outside the current plan.
export function forFood(course) {
  const medicines = new Map(course.columns.map(({ medicineId, code, name }) =>
    [medicineId, { code, name }]));
  const byDate = new Map();

  for (const { date, medicine_id, mark } of course.doses) {
    if (!byDate.has(date)) byDate.set(date, new Map());
    const day = byDate.get(date);

    day.set(medicine_id, day.get(medicine_id) || mark === "✅");
  }

  const days = new Map();

  for (const [date, day] of byDate) {
    const meds = [];

    for (const [id, medicine] of medicines) {
      if (day.has(id)) meds.push({ ...medicine, taken: day.get(id) });
    }

    days.set(date, meds);
  }

  return { course, name: course.name, days };
}
