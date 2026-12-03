import type { ValidateFunction } from "ajv";
import type { Measurement } from "./weight.generated.js";

export declare const measurement: ValidateFunction<Measurement>;

export declare const records: ValidateFunction<Record<string, Measurement>>;

export declare const weight: ValidateFunction<number>;
