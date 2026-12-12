// Read catalog records by product ID, optionally including archived products.
import { and, eq, sql } from "drizzle-orm";
import { products, product_marks as marksTable } from "#/shared/db/tables.js";
import { Product } from "../product.js";
import { Collection } from "#/shared/db/collection.js";
import { nextRecordId } from "#/shared/db/query.js";

const active = record => !record.deleted;

export const activeItems = records =>
  Object.fromEntries(Object.entries(records).filter(([, record]) => active(record)));

const available = sql`${products.is_archived} IS NOT 1`;

export function readProductRecords({ orm }, condition) {
  const rows = orm.select({ product: products, mark: marksTable.mark }).from(products)
    .leftJoin(marksTable, eq(marksTable.product_id, products.id)).where(condition)
    .orderBy(sql`${products}.rowid`, marksTable.position).all();
  const records = new Map();

  for (const { product: { id, name, type, is_archived }, mark } of rows) {
    if (!records.has(id)) records.set(id, {
      name, type, ...(is_archived !== null && { deleted: Boolean(is_archived) }),
    });
    if (mark !== null) (records.get(id).marks ??= []).push(mark);
  }

  return Object.fromEntries(records);
}

function findProduct(rows, id, condition) {
  const [record] = Object.values(readProductRecords(rows, and(eq(products.id, id), condition)));

  return record ?? null;
}

export function saveProduct({ orm }, id, record, current) {
  const { name, type, deleted, marks } = record;
  const fields = {
    name, type, is_archived: deleted == null ? null : Number(deleted),
  };

  if (current) orm.update(products).set(fields).where(eq(products.id, id)).run();
  else orm.insert(products).values({ id, ...fields }).run();

  if (JSON.stringify(current?.marks) === JSON.stringify(marks)) return;
  if (current?.marks?.length) orm.delete(marksTable).where(eq(marksTable.product_id, id)).run();
  marks?.forEach((mark, position) =>
    orm.insert(marksTable).values({ product_id: id, position, mark }).run());
}

class ProductCatalog {
  add = async (record, reuseName = false) => {
    let id;

    await Collection.write("products", rows => {
      if (reuseName) {
        const active = rows.orm.select({ id: products.id, name: products.name }).from(products)
          .where(available).orderBy(sql`rowid`).all();
        const name = record.name.trim().toLowerCase();
        id = active.find(row => row.name.trim().toLowerCase() === name)?.id;
        if (id) return false;
      }

      id = nextRecordId(rows.orm, products, "m");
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
  return Collection.read(rows => readProductRecords(rows, includeDeleted ? undefined : available));
}

export const readMarketItem = id => Collection.read(rows => findProduct(rows, id, available));

export async function foodProducts({ includeDeleted = false } = {}) {
  const condition = and(eq(products.type, "food"), includeDeleted ? undefined : available);
  const items = await Collection.read(rows => readProductRecords(rows, condition));

  return Object.entries(items).map(([id, raw]) => new Product(raw, id))
    .map(p => ({ id: p.id, name: p.name, marks: p.marks, ...(p.deleted && { deleted: true }) }));
}
