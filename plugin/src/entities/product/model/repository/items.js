// Read catalog records by product ID, optionally including archived products.
import { Product } from "../product.js";
import { Collection } from "#/shared/db/collection.js";
import { nextId } from "#/shared/lib/ids.js";

const active = record => !record.deleted;

export const activeItems = records =>
  Object.fromEntries(Object.entries(records).filter(([, record]) => active(record)));

export function readProductRecords({ select }, where, includeDeleted = true) {
  const products = select("products", {
    where, whereNot: includeDeleted ? undefined : { is_archived: 1 }, orderBy: ["rowid"],
  });
  const records = Object.fromEntries(products.map(({ id, name, type, is_archived }) => [
    id, { name, type, ...(is_archived !== null && { deleted: Boolean(is_archived) }) },
  ]));

  if (products.length) {
    const marks = select("product_marks", {
      where: where?.id === undefined ? undefined : { product_id: where.id },
      orderBy: ["product_id", "position"],
    });

    for (const { product_id, mark } of marks) {
      const record = records[product_id];

      if (record) (record.marks ??= []).push(mark);
    }
  }

  return records;
}

function findProduct(rows, id, includeDeleted) {
  const records = readProductRecords(rows, { id }, includeDeleted);

  return Object.hasOwn(records, id) ? records[id] : null;
}

export function saveProduct({ insert, update, deleteWhere }, id, record, current) {
  const { name, type, deleted, marks } = record;
  const fields = {
    name, type, is_archived: deleted == null ? null : Number(deleted),
  };

  if (current) update("products", fields, { id });
  else insert("products", { id, ...fields });

  if (JSON.stringify(current?.marks) === JSON.stringify(marks)) return;
  if (current?.marks?.length) deleteWhere("product_marks", { product_id: id });
  marks?.forEach((mark, position) => insert("product_marks", { product_id: id, position, mark }));
}

class ProductCatalog {
  add = async (record, reuseName = false) => {
    let id;

    await Collection.write("products", rows => {
      if (reuseName) {
        const active = rows.select("products", {
          columns: ["id", "name"], whereNot: { is_archived: 1 }, orderBy: ["rowid"],
        });
        const name = record.name.trim().toLowerCase();
        id = active.find(row => row.name.trim().toLowerCase() === name)?.id;
        if (id) return false;
      }

      const ids = rows.select("products", { columns: ["id"] }).map(row => row.id);
      id = nextId("m", ids);
      saveProduct(rows, id, record);
      return true;
    });
    return id;
  };

  update = (id, edit) => Collection.write("products", rows => {
    const current = findProduct(rows, id);
    const record = current && edit(current);

    if (!record) return false;
    saveProduct(rows, id, record, current);
    return true;
  });
}

export const catalog = new ProductCatalog();

export function readItems({ includeDeleted = false } = {}) {
  return Collection.read(rows => readProductRecords(rows, undefined, includeDeleted));
}

export const readMarketItem = id => Collection.read(rows => findProduct(rows, id, false));

export async function foodProducts(options) {
  const items = await Collection.read(rows =>
    readProductRecords(rows, { type: "food" }, options?.includeDeleted ?? false));

  return Object.entries(items).map(([id, raw]) => new Product(raw, id))
    .map(p => ({ id: p.id, name: p.name, marks: p.marks, ...(p.deleted && { deleted: true }) }));
}
