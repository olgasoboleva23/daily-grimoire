<script setup>
import { t } from "#/shared/i18n/index.js";
import { computed } from "vue";
import { pages } from "#/shared/config/index.js";
import { Task, useTaskStore } from "#/entities/task/index.js";
import { Purchase, RewardWindow, useShopStore } from "#/entities/shop/index.js";
import { buy } from "#/features/buy-reward/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openWindow } from "#/shared/ui/Window/index.ts";

const taskStore = useTaskStore();
const shopStore = useShopStore();

const earnedGold = computed(() => Task.earned(taskStore.occurrences));
const balance = computed(() => Purchase.balance(earnedGold.value, shopStore.purchases ?? []));
</script>

<template>
  <div class="ui-view__page markdown-preview-view markdown-rendered dashboard">
    <h2>{{ pages.shop.title }}</h2>
    <div class="ui-shop">
      <div class="ui-shop__balance ui-center ui-gap-l">
        <span class="ui-shop__balance-icon">✨</span>
        <span>{{ t("common.fields.gold") }}</span>
        <span class="ui-shop__balance-amount">{{ balance }}</span>
      </div>
      <div class="ui-shop__items ui-col ui-gap-xl">
        <div v-for="reward in shopStore.rewards" :key="reward.id" class="ui-row ui-gap-m">
          <button
            class="ui-shop__item"
            :disabled="!(reward.cost <= balance)"
            @click="buy(reward.name, reward.cost)"
          >
            <span class="ui-shop__item-name">{{ reward.name }}</span>
            <span class="ui-shop__item-cost">{{ reward.cost }} ✨</span>
          </button>
          <UiButton
            :title="t('widgets.shop.edit')"
            @click="openWindow(RewardWindow, { id: reward.id, before: reward })"
          >
            <span class="ui-pencil">✎</span>
          </UiButton>
        </div>
        <UiButton
          kind="add"
          :title="t('widgets.shop.new')"
          @click="openWindow(RewardWindow)"
        >+</UiButton>
      </div>
    </div>
  </div>
</template>
