import type { ValidateFunction } from "ajv";

export declare const jsonObject: ValidateFunction<Record<string, unknown>>;

export declare const storedRecords: ValidateFunction<Record<string, Record<string, unknown>>>;
