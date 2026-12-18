import { MarketItem } from "#/entities/product/model/marketItem.js";
import { ShoppingNeed } from "#/entities/product/model/shoppingNeed.js";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { eq } from "drizzle-orm";
import { shopping_list as entries, shopping_needs as needs } from "#/shared/db/tables.js";
import { Component } from "obsidian";
import { startDatabase } from "#/app/database.js";
import { DishOperations } from "#/entities/dish/index.js";
import { ProductOperations } from "#/entities/product/index.js";
import { MarketItemOperations } from "#/entities/product/operation/marketItem.js";
import { DATABASE } from "#/shared/config/paths.js";
import { database } from "#/shared/db/connection.js";
import { vault } from "./vault.mjs";

export async function testDatabase(t, fixture = vault()) {
  const { app, files, io } = fixture;
  const plugin = new Component();
  plugin.app = app;
  Object.assign(app.vault, {
    on: () => ({ off() {} }),
    createBinary: (path, bytes) => { files[path] = bytes; },
    readBinary: file => files[file.path],
    modifyBinary: (file, bytes) => {
      if (io.failing > 0) { io.failing--; throw new Error("disk"); }
      files[file.path] = bytes;
    },
  });
  await startDatabase(plugin);
  t.after(() => plugin.unload());
  return { ...fixture, plugin, image: () => files[DATABASE] };
}

export async function seedFood(days) {
  await database.write(db => {
    for (const [date, { eaten = [], note = "" }] of Object.entries(days)) {
      db.run("INSERT INTO food_days(date) VALUES (?)", [date]);
      const dayId = db.exec("SELECT last_insert_rowid()")[0].values[0][0];
      if (note) db.run("INSERT INTO notes(target_kind,target_id,text) VALUES ('food_day',?,?)", [dayId, note]);
      eaten.forEach(({ kind, id }, i) => {
        db.run("INSERT INTO food_meals(food_day_id,position,product_id,dish_id) VALUES (?, ?, ?, ?)",
          [dayId, i, kind === "product" ? id : null, kind === "dish" ? id : null]);
      });
    }
    return true;
  }, "food");
}

export const seedMeasurements = (weights = {}, journals = {}) => database.write(db => {
  for (const [id, { date, kg }] of Object.entries(weights))
    db.run("INSERT INTO weight_measurements(id,date,kg) VALUES (?,?,?)", [id, date, kg]);
  function reasonsFor(table, key, id, labels) {
    labels.forEach((label, i) => {
      db.run("INSERT OR IGNORE INTO journal_reasons(label) VALUES (?)", [label]);
      db.run(`INSERT INTO ${table}(${key},reason_id,position)
        SELECT ?,id,? FROM journal_reasons WHERE label=?`, [id, i, label]);
    });
  }
  for (const [id, { name, reasons, lag, deleted, entries }] of Object.entries(journals)) {
    db.run("INSERT INTO journals(id,name,lag,is_deleted) VALUES (?,?,?,?)",
      [id, name, lag, Number(!!deleted)]);
    reasonsFor("journal_reason_options", "journal_id", id, reasons);
    for (const [date, { level, reasons }] of Object.entries(entries)) {
      db.run("INSERT INTO journal_entries(journal_id,date,level) VALUES (?,?,?)", [id, date, level]);
      const entry = db.exec("SELECT last_insert_rowid()")[0].values[0][0];
      reasonsFor("journal_entry_reasons", "entry_id", entry, reasons);
    }
  }
  return true;
});

export const readMeasurements = () => database.read(db => {
  const weights = {}, journals = {};
  db.each("SELECT id,date,kg FROM weight_measurements ORDER BY rowid", ({ id, date, kg }) => {
    weights[id] = { date, kg };
  });
  db.each("SELECT * FROM journals ORDER BY id", ({ id, name, lag, is_deleted }) => {
    journals[id] = { name, lag, reasons: [], entries: {} };
    if (is_deleted) journals[id].deleted = true;
  });
  db.each(`SELECT o.journal_id,r.label FROM journal_reason_options o JOIN journal_reasons r ON r.id=o.reason_id
    ORDER BY o.position`, ({ journal_id, label }) => journals[journal_id].reasons.push(label));
  db.each(`SELECT e.journal_id,e.date,e.level,r.label FROM journal_entries e
    LEFT JOIN journal_entry_reasons x ON x.entry_id=e.id LEFT JOIN journal_reasons r ON x.reason_id=r.id
    ORDER BY e.id,x.position`, ({ journal_id, date, level, label }) => {
    const row = journals[journal_id].entries[date] ??= { level, reasons: [] };
    if (label !== null) row.reasons.push(label);
  });
  return { weights, journals };
});

function saveShoppingEntry(id, record) {
  const fields = { product_id: record.item, purchased_on: record.done ?? null };

  MarketItem.insert().values({ id, ...fields })
    .onConflictDoUpdate({ target: entries.id, set: fields }).run();
  ShoppingNeed.delete().where(eq(needs.list_id, id)).run();
  record.needs?.forEach(({ dish, amount }, position) =>
    ShoppingNeed.insert().values({ list_id: id, position, dish, amount }).run());
}

export async function seedMarket({ products = {}, dishes = {}, list = {} } = {}) {
  await RecordModel.transaction(() => {
    const existing = ProductOperations.index();
    for (const [id, record] of Object.entries(products))
      ProductOperations.saveRecord(Number(id), record, existing[id]);
    const recipes = new Map(DishOperations.index().map(({ id, record }) => [id, record]));
    for (const [id, record] of Object.entries(dishes))
      DishOperations.saveRecord(Number(id), record, recipes.get(Number(id)));
    for (const [id, record] of Object.entries(list)) saveShoppingEntry(Number(id), record);
    return true;
  });
}

export const readMarketRows = () => RecordModel.read(() => ({
  products: ProductOperations.index(),
  list: MarketItemOperations.index(),
  dishes: Object.fromEntries(DishOperations.index().map(({ id, record }) => [id, record])),
}));
