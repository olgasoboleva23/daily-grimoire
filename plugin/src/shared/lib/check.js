// The accepted input or the problem returned by a contract check.
import * as v from "valibot";

export const ok = value => ({ valid: true, value });

export const fail = problem => ({ valid: false, problem });

export function check(schema, input) {
  const result = v.safeParse(schema, input, { abortEarly: true });

  if (result.success) return ok(result.output);
  const [issue] = result.issues;
  const path = v.getDotPath(issue);

  return fail(path ? `${path}: ${issue.message}` : issue.message);
}
