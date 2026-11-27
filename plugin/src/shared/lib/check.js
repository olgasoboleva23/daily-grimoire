// Contract results keep the first problem and its path for the caller.
import cloneDeep from "lodash/cloneDeep.js";

export const ok = value => ({ valid: true, value });

export const fail = problem => ({ valid: false, problem });

export function check(validator, input, message = undefined) {
  if (validator.normalizes) {
    // A parent lets Ajv transform a standalone string as well as fields of a form.
    const form = { value: input && typeof input === "object" ? cloneDeep(input) : input };

    if (validator(form.value, { parentData: form, parentDataProperty: "value" }))
      return ok(form.value);
  } else if (validator(input)) return ok(input);
  const [issue] = validator.errors;
  const custom = issue.parentSchema?.errorMessage;
  const problem = message ?? (typeof custom === "string" ? custom : custom?.[issue.keyword])
    ?? issue.message;
  const path = issue.instancePath.split("/").slice(1)
    .map(key => key.replace(/~1/g, "/").replace(/~0/g, "~"));

  if (issue.keyword === "required") path.push(issue.params.missingProperty);
  return fail(path.length ? `${path.join(".")}: ${problem}` : problem);
}

export function parse(validator, input, source = "") {
  const result = check(validator, input);

  if (!result.valid) throw new TypeError(source ? `${source}: ${result.problem}` : result.problem);
  return result.value;
}
