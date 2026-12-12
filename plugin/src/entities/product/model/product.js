// A catalog product and its fields as shown in the food journal and ingredient picker.
import { writeOrderedLinks } from "#/shared/db/orderedLinks.js";
import { DbModel } from "#/shared/db/dbModel.js";
import { and, eq, sql } from "drizzle-orm";
import { products, product_marks as marksTable } from "#/shared/db/tables.js";
import isEqual from "lodash/isEqual.js";

const available = sql`${products.is_archived} IS NOT 1`;

export class Product extends DbModel {
  static scope = "products";
  static table = products;

  static readAll(orm, condition) {
    const rows = orm.select({ product: products, mark: marksTable.mark_id }).from(products)
      .leftJoin(marksTable, eq(marksTable.product_id, products.id)).where(condition)
      .orderBy(sql`${products}.rowid`, marksTable.position).all();
    const records = new Map();

    for (const { product: { id, name, type, is_archived }, mark } of rows) {
      if (!records.has(id)) records.set(id, {
        name, type, ...(is_archived !== null && { deleted: is_archived }),
      });
      if (mark !== null) (records.get(id).marks ??= []).push(mark);
    }

    return Object.fromEntries(records);
  }

  static save(orm, id, record, current) {
    const { name, type, deleted, marks } = record;
    const fields = {
      name, type, is_archived: deleted ?? null,
    };

    if (current) orm.update(products).set(fields).where(eq(products.id, id)).run();
    else id = orm.insert(products).values({ id, ...fields })
      .returning({ id: products.id }).get().id;

    if (!isEqual(current?.marks, marks))
      writeOrderedLinks(orm, marksTable, marksTable.product_id, id, marksTable.mark_id,
        marks ?? []);
    return id;
  }

  static find(id) {
    return this.read(orm => this.readAll(orm, and(eq(products.id, id), available))[id] ?? null);
  }

  static active(records) {
    return Object.fromEntries(Object.entries(records)
      .filter(([, record]) => !record.deleted));
  }

  static foods(records, { includeDeleted = false } = {}) {
    return Object.entries(records)
      .filter(([, row]) => row.type === "food" && (includeDeleted || !row.deleted))
      .map(([id, row]) => ({ id: Number(id), name: row.name, marks: row.marks ?? [],
        ...(row.deleted && { deleted: true }) }));
  }

  static async add(record, reuseName = false) {
    let id;

    await this.transaction(orm => {
      if (reuseName) {
        const active = orm.select({ id: products.id, name: products.name }).from(products)
          .where(available).orderBy(sql`rowid`).all();
        const name = record.name.trim().toLowerCase();
        id = active.find(row => row.name.trim().toLowerCase() === name)?.id;
        if (id) return false;
      }

      id = this.save(orm, undefined, record);
      return true;
    });
    return id;
  }

  static update(id, edit) {
    return this.transaction(orm => {
      const current = this.readAll(orm, eq(products.id, id))[id];
      const record = current && edit(current);

      if (!record) return false;
      this.save(orm, id, record, current);
      return true;
    });
  }

  get name() { return this.record.name; }
  get isFood() { return this.record.type === "food"; }
  get marks() { return this.record.marks ?? []; }
  get deleted() { return this.record.deleted; }
}
