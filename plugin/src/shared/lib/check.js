// Contract results keep the first problem and its path for the caller.
export const ok = value => ({ valid: true, value });

export const fail = problem => ({ valid: false, problem });

export function check(validator, input, message = undefined) {
  if (validator(input)) return ok(input);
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
