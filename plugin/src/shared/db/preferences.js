// Each preference owns its value, including ordered lists and nested options.
export function readPreferences({ orm }, table) {
  return Object.fromEntries(orm.select().from(table).all()
    .map(({ key, value }) => [key, JSON.parse(value)]));
}

export function writePreferences({ orm }, table, values) {
  for (const [key, value] of Object.entries(values)) {
    const encoded = JSON.stringify(value);

    orm.insert(table).values({ key, value: encoded })
      .onConflictDoUpdate({ target: table.key, set: { value: encoded } }).run();
  }

  return values;
}
