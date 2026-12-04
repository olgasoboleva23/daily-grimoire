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

function countedUnit(unit, value) {
  if (!Object.hasOwn(amountUnits, unit)) return unit;
  const forms = amountUnits[unit];

  if (forms.length === 1) return forms[0];
  const plural = plurals.select(value);

  return forms[plural === "one" ? 0 : plural === "many" ? 2 : 1];
}

export function scaleAmount(amount, factor) {
  if (amount?.value == null) {
    return { amount: amount?.text ?? "", original: !!amount?.text && factor !== 1 };
  }

  const unit = countedUnit(amount.unit, (amount.to ?? amount.value) * factor);
  const text = [quantityText(amount, factor), unit].filter(Boolean).join(" ");

  return { amount: text, original: false };
}

export function portionIngredients(ingredients, factor) {
  return ingredients.map(i => ({
    ...i, ...scaleAmount(i.amount, factor),
    alt: i.alt.map(a => ({ ...a, ...scaleAmount(a.amount, factor) })),
  }));
}
