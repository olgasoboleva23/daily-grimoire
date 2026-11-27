// Validate journal changes and the editable food settings.
import * as schema from "./food.yaml";
import { check } from "#/shared/lib/check.js";

export const eaten = input => check(schema.eaten, input);

export const removal = input => check(schema.removal, input);

export const note = input => check(schema.note, input);

export const marks = input => check(schema.marks, input);

export const trainingTask = input => check(schema.id, input);
