import { eq } from "drizzle-orm";
import { products as productTable } from "#/shared/db/tables.js";
import { Component } from "obsidian";
import { startDatabase } from "#/app/database.js";
import { readDishRecords, writeDish } from "#/entities/dish/index.js";
import { readProductRecords, saveProduct } from "#/entities/product/model/repository/items.js";
import { readShoppingRecords, saveShoppingEntry } from "#/entities/product/model/repository/list.js";
import { DATABASE } from "#/shared/config/paths.js";
import { Collection } from "#/shared/db/collection.js";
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
      db.run("INSERT INTO food_days VALUES (?, ?)", [date, note]);
      eaten.forEach((id, i) => {
        const [product] = db.exec("SELECT id FROM products WHERE id=?", [id]);
        const [dish] = db.exec("SELECT id FROM dishes WHERE id=?", [id]);
        db.run("INSERT INTO food_meals VALUES (?, ?, ?, ?)",
          [date, i, product ? id : null, dish ? id : null]);
      });
    }
    return true;
  }, "food");
}

export const seedMeasurements = (weights = {}, journals = {}) => database.write(db => {
  for (const [id, { date, kg }] of Object.entries(weights))
    db.run("INSERT INTO weight_measurements(id,date,kg) VALUES (?,?,?)", [id, date, kg]);
  for (const [id, { name, reasons, lag, deleted, entries }] of Object.entries(journals)) {
    db.run("INSERT INTO journals(id,name,reasons,lag,deleted) VALUES (?,?,?,?,?)",
      [id, name, JSON.stringify(reasons), lag, deleted === undefined ? null : Number(deleted)]);
    for (const [date, { level, reasons }] of Object.entries(entries))
      db.run("INSERT INTO journal_entries(journal_id,date,level,reasons) VALUES (?,?,?,?)",
        [id, date, level, JSON.stringify(reasons)]);
  }
  return true;
});

export const readMeasurements = () => database.read(db => {
  const weights = {}, journals = {};
  db.each("SELECT id,date,kg FROM weight_measurements ORDER BY rowid", ({ id, date, kg }) => {
    weights[id] = { date, kg };
  });
  db.each("SELECT * FROM journals ORDER BY rowid", ({ id, name, lag, reasons, deleted }) => {
    journals[id] = { name, lag, reasons: JSON.parse(reasons), entries: {} };
    if (deleted !== null) journals[id].deleted = Boolean(deleted);
  });
  db.each("SELECT * FROM journal_entries", ({ journal_id, date, level, reasons }) => {
    journals[journal_id].entries[date] = { level, reasons: JSON.parse(reasons) };
  });
  return { weights, journals };
});

export async function seedMarket({ products = {}, dishes = {}, list = {} } = {}) {
  await Collection.write(undefined, rows => {
    for (const [id, record] of Object.entries(products))
      saveProduct(rows, id, record, readProductRecords(rows, eq(productTable.id, id))[id]);
    for (const [id, record] of Object.entries(dishes)) writeDish(rows, id, record);
    for (const [id, record] of Object.entries(list)) saveShoppingEntry(rows, id, record);
    return true;
  });
}

export const readMarketRows = () => Collection.read(rows => ({
  products: readProductRecords(rows),
  list: readShoppingRecords(rows),
  dishes: Object.fromEntries(readDishRecords(rows).map(({ id, record }) => [id, record])),
}));
