// Contract results keep the first problem and its path for the caller.
import localizeRu from "ajv-i18n/localize/ru/index.js";
import { locale, t } from "#/shared/i18n/index.js";
import cloneDeep from "lodash/cloneDeep.js";

/** @template T @param {T} value @returns {{ valid: true, value: T }} */
export const ok = value => ({ valid: true, value });

/** @param {string} problem @returns {{ valid: false, problem: string }} */
export const fail = problem => ({ valid: false, problem });

/** @template T @typedef {import("ajv").ValidateFunction<T> & { normalizes?: boolean }} Validator */
/** @template T @typedef {ReturnType<typeof ok<T>> | ReturnType<typeof fail>} CheckResult */

/**
 * @template T
 * @param {Validator<T>} validator
 * @param {unknown} input
 * @param {string} [message]
 * @returns {CheckResult<T>}
 */
export function check(validator, input, message = undefined) {
  if (validator.normalizes) {
    // A parent lets Ajv transform a standalone string as well as fields of a form.
    const form = { value: input && typeof input === "object" ? cloneDeep(input) : input };

    if (validator(form.value, { parentData: form, parentDataProperty: "value" }))
      return ok(form.value);
  } else if (validator(input)) return ok(input);
  const [issue] = validator.errors;
  const custom = issue.parentSchema?.errorMessage;
  const key = typeof custom === "string" ? custom : custom?.[issue.keyword];

  if (!key && !message && locale === "ru") localizeRu([issue]);
  const problem = message ?? (key ? t(key) : issue.message);
  const path = issue.instancePath.split("/").slice(1)
    .map(key => key.replace(/~1/g, "/").replace(/~0/g, "~"));

  if (issue.keyword === "required") path.push(issue.params.missingProperty);
  return fail(path.length ? `${path.join(".")}: ${problem}` : problem);
}

/** @template T @param {Validator<T>} validator @param {unknown} input @param {string} [source] */
export function parse(validator, input, source = "") {
  const result = check(validator, input);

  if (!result.valid) throw new TypeError(source ? `${source}: ${result.problem}` : result.problem);
  return result.value;
}
