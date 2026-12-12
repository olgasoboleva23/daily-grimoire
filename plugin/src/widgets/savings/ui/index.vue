<!-- Savings: a jar per goal (its picture greyed above what's saved, the bar, a ✦ stamp per
     deposit), the payday's "put in" with ✓ done until the deposit is in, the next paydays -->
<script>
import { todayYmd } from "#/shared/lib/dates.js";
import { SavingsJar } from "../model/savingsJar.js";
import { SAVINGS } from "#/shared/config/index.js";
import { readJars } from "../model/repository/savings.js";

async function loadSavings({ app }) {
  const today = todayYmd();
  const jars = (await readJars(app)).map(({ file, text, props }) => {
    const jar = new SavingsJar(text, file.path, props);
    const image = props.image
      && app.metadataCache.getFirstLinkpathDest(String(props.image), file.path);

    return {
      path: file.path, name: props.goal ?? file.basename,
      img: image && app.vault.getResourcePath(image), ...jar.summaryOn(today),
    };
  });

  return { jars, empty: t("widgets.savings.note", { path: SAVINGS }) };
}
</script>

<script setup>
import { t } from "#/shared/i18n/index.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import UiWidget from "#/shared/ui/UiWidget.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiEmpty from "#/shared/ui/UiEmpty/index.vue";
import { askValue } from "#/shared/ui/Window/index.ts";
import { paydaySum } from "../model/repository/savings.js";
import { deposit } from "../operation/savings.js";

// ✓ done: the jar's per_payday; without one ("your part") the sum is asked
async function done(path) {
  const sum = paydaySum(path) ?? await askValue({
    title: t("widgets.savings.depositTitle"), name: t("widgets.savings.sum"),
    type: "number", placeholder: t("widgets.savings.amountHint"), required: true,
    submit: t("widgets.savings.putIn"),
  });

  if (sum !== null) await deposit(path, sum);
}
</script>

<template>
  <UiWidget
    v-slot="{ data }"
    :load="loadSavings"
    :watches="[`${SAVINGS}/`]"
  >
    <UiEmpty v-if="!data.jars.length" :text="data.empty" />
    <div v-else class="ui-savings">
      <div v-for="j in data.jars" :key="j.path" class="ui-jar">
        <div class="ui-jar__goal ui-row ui-gap-xl">
          <div class="ui-jar__pic">
            <template v-if="j.img">
              <img class="ui-jar__img" :src="j.img" alt="">
              <img
                class="ui-jar__img ui-jar__img--grey"
                :src="j.img"
                alt=""
                :style="j.greyed"
              >
            </template>
          </div>
          <div>
            <div class="ui-jar__name">✦ {{ j.name }}</div>
            <div class="ui-jar__big">{{ j.big }}</div>
            <div class="ui-jar__note">{{ j.note }}</div>
          </div>
        </div>
        <div v-if="j.fill !== null" class="ui-jar__bar">
          <i class="ui-jar__fill" :style="`width: ${j.fill}%`" />
        </div>
        <div class="ui-jar__stamps ui-flex ui-wrap ui-gap-s">
          <span
            v-for="(on, i) in j.stamps"
            :key="i"
            :class="['ui-jar__stamp ui-center', { 'ui-jar__stamp--on': on }]"
          >✦</span>
        </div>
        <div v-if="j.due" class="ui-jar__due ui-row ui-between ui-gap-m">
          <span>
            {{ j.due.when }}:
            <b class="ui-jar__due-sum">{{ t("widgets.savings.deposit") }} {{ j.due.sum }}</b>
          </span>
          <UiButton kind="pill" @click="done(j.path)">
            <UiIcon name="done" /> {{ t("widgets.savings.done") }}
          </UiButton>
        </div>
        <div class="ui-jar__next ui-text-center">
          {{ t("widgets.savings.nextPayday") }} {{ j.next }}
        </div>
      </div>
    </div>
  </UiWidget>
</template>
