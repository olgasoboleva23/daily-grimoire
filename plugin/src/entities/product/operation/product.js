// Read and write catalog products together with their ordered marks.
import { t as tr } from "#/shared/i18n/index.js";
import { ProductMark } from "../model/productMark.js";
import { and, eq, sql } from "drizzle-orm";
import { writeOrderedLinks, products, product_marks as marksTable } from "#/shared/db/index.js";
import isEqual from "lodash/isEqual.js";
import { Notice } from "obsidian";
import { serial } from "#/shared/vault/index.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/product.js";
import { Product } from "../model/product.js";

export const adding = serial();

export class ProductOperations extends RecordOperations {
  static index() {
    return Product.read(() => ProductOperations.#rows());
  }

  static #rows(condition = undefined) {
    const rows = Product.select({ product: products, mark: marksTable.mark_id })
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

  static saveRecord(id, record, current) {
    const { name, type, deleted, marks } = record;
    const fields = {
      name, type, is_archived: deleted ?? null,
    };

    if (current) Product.updateTable().set(fields).where(eq(products.id, id)).run();
    else id = Product.insert().values({ id, ...fields })
      .returning({ id: products.id }).get().id;

    if (!isEqual(current?.marks, marks))
      writeOrderedLinks(ProductMark, marksTable.product_id, id, marksTable.mark_id,
        marks ?? []);
    return id;
  }

  static find(id) {
    return Product.read(() => this.#rows(and(eq(products.id, id), Product.available))[id]
      ?? null);
  }

  async #add(record, reuseName = false) {
    let id;

    await Product.transaction(() => {
      if (reuseName) {
        const active = Product.select({ id: products.id, name: products.name })
          .where(Product.available).orderBy(sql`rowid`).all();
        const name = record.name.trim().toLowerCase();
        id = active.find(row => row.name.trim().toLowerCase() === name)?.id;
        if (id) return false;
      }

      id = ProductOperations.saveRecord(undefined, record);
      return true;
    });
    return id;
  }

  addProduct = async ({ name, marks = [] }) => {
    const result = contract.product({ name, type: "food", marks });

    return this.apply(result, value => adding(() => this.#add(contract.catalogRecord(value))),
      null);
  };

  editProduct = async (id, values, before) => {
    let problem;
    const saved = await Product.transaction(() => {
      const current = ProductOperations.#rows(eq(products.id, id))[id];

      if (!current || current.deleted || !RecordOperations.matches(current, before)) return false;
      const result = contract.product(values);

      if (result.valid) {
        const record = contract.catalogRecord(result.value, current);

        ProductOperations.saveRecord(id, record, current);
        return true;
      }

      problem = result.problem;
      return false;
    });

    if (problem) return this.say(problem);
    if (!saved) new Notice(tr("planning.market.itemChanged"));
    return saved;
  };

  resolveProduct = async (name, type, id) => {
    if (!id) return this.apply(contract.product({ name, type }),
      value => this.#add(contract.catalogRecord(value), true));

    if (!await Product.find(id)) throw new Error(tr("planning.market.missingRecord", { id }));
    return id;
  };
}

export const { addProduct, editProduct, resolveProduct } = new ProductOperations(Product);
