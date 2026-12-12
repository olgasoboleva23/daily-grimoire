import { t as tr } from "#/shared/i18n/index.js";

// Stored recipe amounts have numeric endpoints, literal text, or no value.
export const amountUnits = {
  g: ["г"], kg: ["кг"], ml: ["мл"], l: ["л"], pc: ["шт"], tsp: ["ч. л."], tbsp: ["ст. л."],
  glass: ["стакан", "стакана", "стаканов"], clove: ["зубчик", "зубчика", "зубчиков"],
  pinch: ["щепотка", "щепотки", "щепоток"], head: ["головка", "головки", "головок"],
  can: ["банка", "банки", "банок"], packet: ["пакетик", "пакетика", "пакетиков"],
  cup: ["чашка", "чашки", "чашек"], oz: ["унция", "унции", "унций"],
  lb: ["фунт", "фунта", "фунтов"],
};

const fractions = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
const numeral = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d*\s*[¼½¾⅓⅔]|\d+(?:[.,]\d+)?)`;
const inputPattern = new RegExp(`^(~?)\\s*(${numeral})(?:\\s*[-–—]\\s*(${numeral}))?$`, "u");
const plurals = new Intl.PluralRules("ru");
const format = new Intl.NumberFormat("ru", { useGrouping: false, maximumFractionDigits: 8 });

function numeric(text) {
  const last = text.at(-1);

  if (last in fractions) return Number(text.slice(0, -1).trim()) + fractions[last];
  if (!text.includes("/")) return Number(text.replace(",", "."));
  const [whole, part] = text.split(/\s+/);
  const [top, bottom] = (part ?? whole).split("/").map(Number);

  return (part ? Number(whole) : 0) + top / bottom;
}

// Validate the editable numeric field. The unit comes only from its separate control.
export function inputQuantity(text) {
  const match = inputPattern.exec(text?.trim() ?? "");

  if (!match) return null;
  const [, approximate, first, last] = match;
  const value = numeric(first), to = last && numeric(last);

  if (!Number.isFinite(value) || (last && !Number.isFinite(to))) return null;
  return { value, ...(last && { to }), ...(approximate && { approximate: true }) };
}

export function quantityKind(text) {
  const amount = inputQuantity(text);

  if (!amount) return "text";
  return amount.to == null ? "number" : "range";
}

export function normalizeRange(text) {
  return text.replace(/\s*[-–—]\s*/gu, "–").replaceAll(".", ",");
}

function quantityText(amount, factor) {
  const show = value => {
    const fraction = factor === 1 && Object.keys(fractions).find(k => fractions[k] === value);

    return fraction || format.format(value * factor);
  };

  const quantity = amount.to == null ? show(amount.value)
    : `${show(amount.value)}–${show(amount.to)}`;

  return (amount.approximate ? "~" : "") + quantity;
}

export function amountFields(amount) {
  if (amount?.value == null) return { quantity: amount?.text ?? "", unit: "", range: false };
  return { quantity: quantityText(amount, 1), unit: amount.unit ?? "", range: amount.to != null };
}

export function amountUnitLabel(unit, value = 1) {
  if (!Object.hasOwn(amountUnits, unit)) return unit;
  const plural = plurals.select(value);
  const form = amountUnits[unit].length === 1 || plural === "one" ? "one"
    : plural === "many" ? "many" : "few";

  return tr(`planning.recipes.units.${unit}.${form}`);
}

export function scaleAmount(amount, factor) {
  if (amount?.value == null) {
    return { amount: amount?.text ?? "", original: !!amount?.text && factor !== 1 };
  }

  const unit = amountUnitLabel(amount.unit, (amount.to ?? amount.value) * factor);
  const text = [quantityText(amount, factor), unit].filter(Boolean).join(" ");

  return { amount: text, original: false };
}

export function portionIngredients(ingredients, factor) {
  return ingredients.map(i => ({
    ...i, ...scaleAmount(i.amount, factor),
    alt: i.alt.map(a => ({ ...a, ...scaleAmount(a.amount, factor) })),
  }));
}

// Shopping amounts can be edited as text after the recipe portions are applied.
const shoppingUnits = new Map(Object.entries(amountUnits).flatMap(([unit, labels]) =>
  [unit, ...labels].map(label => [label.replace(/\.$/, ""), unit])));

for (const unit of ["cup", "clove", "pinch", "head", "can", "packet", "glass", "pc", "lb"]) {
  shoppingUnits.set(unit + (unit === "glass" || unit === "pinch" ? "es" : "s"), unit);
}

const measures = {
  g: ["mass", 1], kg: ["mass", 1000], oz: ["mass", 28.349523125], lb: ["mass", 453.59237],
  ml: ["volume", 1], l: ["volume", 1000],
};

export function totalAmounts(amounts) {
  const parts = [];
  const groups = new Map();

  for (const amount of amounts) {
    const text = amount?.trim() ?? "";
    const start = text.search(/\p{L}/u);
    const label = start < 0 ? "" : text.slice(start).toLowerCase().replace(/\.$/, "");
    const unit = label ? shoppingUnits.get(label) : "";
    const number = inputQuantity(start < 0 ? text : text.slice(0, start));

    if (!number || unit === undefined) {
      parts.push(text || tr("planning.recipes.noQuantity"));
      continue;
    }

    const [group, factor] = measures[unit] ?? [unit, 1];

    if (!groups.has(group)) {
      const total = { low: 0, high: 0, unit, factor, approximate: false };
      groups.set(group, total);
      parts.push(total);
    }

    const total = groups.get(group);
    total.low += number.value * factor;
    total.high += (number.to ?? number.value) * factor;
    total.approximate ||= !!number.approximate;
    if (factor > total.factor) {
      total.unit = unit;
      total.factor = factor;
    }
  }

  return parts.map(part => {
    if (typeof part === "string") return part;
    const { low, high, factor, unit, approximate } = part;

    return scaleAmount({
      value: low / factor, to: low === high ? undefined : high / factor, unit, approximate,
    }, 1).amount;
  }).join(" + ");
}
