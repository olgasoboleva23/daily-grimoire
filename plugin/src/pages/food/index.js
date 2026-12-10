// Food page view, data loader and changes that refresh it.
import {
  COURSES, DISHES, FOOD_DATA, FOOD_LOG, JOURNALS_JSON, MARKET_RECORDS,
} from "#/shared/config/index.js";
import View, { loadFood } from "./ui/index.vue";

export default {
  view: View, load: loadFood,
  watches: [FOOD_DATA, FOOD_LOG, DISHES, MARKET_RECORDS, COURSES, JOURNALS_JSON],
};
