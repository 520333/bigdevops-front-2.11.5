<template>
  <button
    type="button"
    :aria-pressed="active"
    :class="['metric-card', { 'metric-card--active': active }]"
  >
    <span class="flex items-center gap-2 metric-card__soft">
      <Icon :icon="icon" :size="16" />
      <span>{{ title }}</span>
      <Tooltip :title="tip">
        <span class="inline-flex"><Icon icon="lucide:circle-help" :size="14" /></span>
      </Tooltip>
    </span>
    <span class="metric-card__value">{{ value }}</span>
    <span
      :class="[
        'text-xs',
        change.better === undefined ? 'metric-card__soft' : '',
        { 'metric-card__good': change.better, 'metric-card__bad': change.better === false },
      ]"
    >
      {{ change.text }}
    </span>
  </button>
</template>
<script lang="ts" setup>
  import { Tooltip } from 'ant-design-vue';
  import Icon from '@/components/Icon/Icon.vue';
  import type { Change } from '../efficiency.data';

  defineProps<{
    title: string;
    icon: string;
    tip: string;
    value: string;
    change: Change;
    active: boolean;
  }>();
</script>
<style lang="less" scoped>
  .metric-card {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    padding: 16px 20px;
    transition: border-color 0.2s;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: var(--component-background-color);
    color: var(--text-color);
    text-align: left;
    cursor: pointer;

    &:hover,
    &:focus-visible,
    &--active {
      border-color: var(--primary-color);
      outline: none;
    }

    &--active {
      box-shadow: inset 0 0 0 1px var(--primary-color);
    }

    &__value {
      margin: 8px 0 4px;
      font-size: 26px;
      font-weight: 600;
      line-height: 1.3;
    }

    &__soft {
      color: var(--text-color-soft);
    }

    &__good {
      color: var(--success-color);
    }

    &__bad {
      color: var(--error-color);
    }
  }
</style>
