<script setup>
import { computed } from "vue";
import { pages } from "#/shared/config/index.js";
import { Task, taskStore } from "#/entities/task/index.js";
import { Purchase, RewardWindow, usePurchaseStore, useRewardStore } from "#/entities/shop/index.js";
import { buy } from "#/features/buy-reward/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { openWindow } from "#/shared/ui/Window/index.ts";

const rewardStore = useRewardStore();
const purchaseStore = usePurchaseStore();
const earnedGold = computed(() => Task.earned(taskStore.tasks));
const balance = computed(() => Purchase.balance(earnedGold.value, purchaseStore.purchases ?? []));
</script>

<template>
  <div class="ui-view__page markdown-preview-view markdown-rendered dashboard">
    <h2>{{ pages.shop.title }}</h2>
    <div class="ui-shop">
      <div class="ui-shop__balance ui-center ui-gap-l">
        <span class="ui-shop__balance-icon">✨</span>
        <span>Gold</span>
        <span class="ui-shop__balance-amount">{{ balance }}</span>
      </div>
      <div class="ui-shop__items ui-col ui-gap-xl">
        <div v-for="reward in rewardStore.rewards" :key="reward.id" class="ui-row ui-gap-m">
          <button
            class="ui-shop__item"
            :disabled="!(reward.cost <= balance)"
            @click="buy(reward.name, reward.cost)"
          >
            <span class="ui-shop__item-name">{{ reward.name }}</span>
            <span class="ui-shop__item-cost">{{ reward.cost }} ✨</span>
          </button>
          <UiButton
            title="Edit reward"
            @click="openWindow(RewardWindow, { id: reward.id, before: reward })"
          >
            <span class="ui-pencil">✎</span>
          </UiButton>
        </div>
        <UiButton kind="add" title="New reward" @click="openWindow(RewardWindow)">+</UiButton>
      </div>
    </div>
  </div>
</template>
