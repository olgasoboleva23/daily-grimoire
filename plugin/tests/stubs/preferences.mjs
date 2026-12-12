import { Setting } from "#/shared/config/setting.js";

// Compare the configured values across fresh imports with different generated row IDs.
export async function storedConfig() {
  const values = await Setting.all();
  if (!Array.isArray(values.dishTypes)) return values;
  return { ...values, dishTypes: values.dishTypes.map(({ id, ...row }) => row) };
}

// Seed invalid stored values without running the application-level settings contract.
export function writeRawSettings(orm, values) {
  for (const [key, value] of Object.entries(values)) {
    orm.insert(Setting.table).values({ key, value }).onConflictDoUpdate({
      target: Setting.table.key, set: { value },
    }).run();
  }
  return true;
}
