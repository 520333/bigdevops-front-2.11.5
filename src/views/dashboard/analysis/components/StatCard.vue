<template>
  <component
    :is="clickable ? 'button' : 'div'"
    :type="clickable ? 'button' : undefined"
    :class="['stat-card', { 'stat-card--link': clickable }]"
    @click="clickable && emit('click')"
  >
    <span class="flex items-center justify-between">
      <span class="stat-card__title">{{ title }}</span>
      <Icon :icon="icon" :size="18" class="stat-card__icon" />
    </span>
    <span :class="['stat-card__value', { 'stat-card__value--danger': danger && value > 0 }]">
      {{ value.toLocaleString() }}
    </span>
    <span class="stat-card__desc">{{ desc }}</span>
  </component>
</template>
<script lang="ts" setup>
  import Icon from '@/components/Icon/Icon.vue';

  defineProps<{
    title: string;
    icon: string;
    value: number;
    desc: string;
    danger?: boolean;
    clickable?: boolean;
  }>();
  const emit = defineEmits<{ click: [] }>();
</script>
<style lang="less" scoped>
  .stat-card {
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

    &--link {
      cursor: pointer;

      &:hover,
      &:focus-visible {
        border-color: var(--primary-color);
        outline: none;

        .stat-card__icon {
          color: var(--primary-color);
        }
      }
    }

    &__title,
    &__desc,
    &__icon {
      color: var(--text-color-soft);
    }

    &__value {
      margin: 8px 0 4px;
      font-size: 30px;
      font-weight: 600;
      line-height: 1.2;

      &--danger {
        color: var(--error-color);
      }
    }

    &__desc {
      font-size: 12px;
    }
  }
</style>
