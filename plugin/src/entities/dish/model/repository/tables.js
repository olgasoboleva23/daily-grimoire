// Generated from app/schema.sql by npm run db:generate.
/* eslint-disable max-len -- Generated expressions can exceed the line limit. */
/* eslint-disable padding-line-between-statements -- Formatted by esbuild. */
import { sqliteTable, text, integer, primaryKey, real } from "drizzle-orm/sqlite-core";
const dishes = sqliteTable("dishes", {
  id: text().primaryKey().notNull(),
  name: text().notNull(),
  type: text(),
  link: text(),
  is_archived: integer()
});
const dish_ingredients = sqliteTable(
  "dish_ingredients",
  {
    dish_id: text().notNull(),
    position: integer().notNull(),
    product_id: text().notNull(),
    amount_value: real(),
    amount_to: real(),
    amount_text: text(),
    amount_unit: text(),
    amount_approximate: integer()
  },
  (table) => [
    primaryKey({ columns: [table.dish_id, table.position], name: "dish_ingredients_dish_id_position_pk" })
  ]
);
const dish_ingredient_alternatives = sqliteTable(
  "dish_ingredient_alternatives",
  {
    dish_id: text().notNull(),
    ingredient_position: integer().notNull(),
    alternative_position: integer().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.dish_id, table.ingredient_position, table.alternative_position], name: "dish_ingredient_alternatives_dish_id_ingredient_position_alternative_position_pk" })
  ]
);
export {
  dish_ingredient_alternatives,
  dish_ingredients,
  dishes
};
/* eslint-enable max-len, padding-line-between-statements -- End generated code. */
