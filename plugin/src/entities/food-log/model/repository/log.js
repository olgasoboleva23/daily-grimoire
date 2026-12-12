import { Collection } from "#/shared/db/collection.js";

const itemOf = row => row.product_id ?? row.dish_id;

function daysBetween(select, from, to) {
  const between = ["date", from, to];
  const entries = select("food_days", { between, orderBy: ["date"] });
  const days = Object.fromEntries(entries.map(({ date, note }) => [date, { note, eaten: [] }]));
  const meals = select("food_meals", { between, orderBy: ["date", "position"] });

  for (const meal of meals) days[meal.date].eaten.push(itemOf(meal));
  return days;
}

export const readLog = (from, to) => Collection.read(({ select }) => daysBetween(select, from, to));

export const readFoodFrequency = (from, to) => Collection.read(({ select }) => {
  const items = ["product_id", "dish_id"];
  const rows = select("food_meals", {
    columns: items, groupBy: items,
    aggregates: [
      { fn: "count", column: "date", distinct: true, as: "count" },
      { fn: "max", column: "date", as: "last", filter: { between: ["date", from, to] } },
    ],
  });

  return new Map(rows.map(row => {
    const item = itemOf(row);

    return [item, { item, count: row.count, last: row.last }];
  }));
});

function pruneDay({ select, deleteWhere }, date) {
  const [meal] = select("food_meals", { columns: ["position"], where: { date }, limit: 1 });

  if (!meal) deleteWhere("food_days", { date, note: "" });
}

export function appendMeal({ date, id }) {
  return Collection.write("food", ({ select, insert, upsert }) => {
    const catalogItem = { columns: ["id"], where: { id }, limit: 1 };
    const [product] = select("products", catalogItem);
    const [dish] = product ? [] : select("dishes", catalogItem);

    if (!product && !dish) return false;
    const [last] = select("food_meals", {
      columns: ["position"], where: { date }, orderBy: ["-position"], limit: 1,
    });

    upsert("food_days", { date }, ["date"]);
    return insert("food_meals", {
      date, position: (last?.position ?? -1) + 1,
      product_id: product?.id ?? null, dish_id: dish?.id ?? null,
    }) === 1;
  });
}

export function deleteMeal({ date, index }) {
  return Collection.write("food", rows => {
    const [meal] = rows.select("food_meals", {
      columns: ["position"], where: { date }, orderBy: ["position"], limit: 1, offset: index,
    });

    if (!meal) return false;
    rows.deleteWhere("food_meals", { date, position: meal.position });
    pruneDay(rows, date);
    return true;
  });
}

export function saveFoodNote({ date, text: note }) {
  return Collection.write("food", rows => {
    rows.upsert("food_days", { date, note }, ["date"]);
    if (!note) pruneDay(rows, date);
    return true;
  });
}
