// The weight log currently loaded from the vault.
import { shallowRef } from "vue";
import { parse } from "valibot";
import * as contract from "../../contract/weight.js";
import { WeightLog } from "../weightLog.js";
import { weights } from "../repository/weight.js";

export const weightStore = {
  log: shallowRef(null),
  putRecords(json) {
    if (json !== null) parse(contract.records, json);
    weights.load(json ?? {});
    this.log.value = json === null ? null : new WeightLog([...weights.records.values()]);
  },
};
