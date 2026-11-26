// The loaded cycle boundaries and the period length from settings.
import { computed, shallowRef } from "vue";
import { parse } from "valibot";
import config from "#/shared/config/index.js";
import * as contract from "../../contract/cycle.js";
import { CycleLog } from "../cycleLog.js";
import { cycles } from "../repository/cycle.js";

const loaded = shallowRef(null);

export const cycleStore = {
  log: computed(() => loaded.value && CycleLog.fromRecords(
    loaded.value.values(), config.cycle.period,
  )),
  putRecords(json) {
    if (json !== null) parse(contract.records, json);
    cycles.load(json ?? {});
    loaded.value = json === null ? null : cycles.records;
  },
};
