<template>
  <ul v-if="items.length" class="build-list">
    <li v-for="item in items" :key="`${item.jobId}-${item.buildNumber}`">
      <button type="button" class="build-list__item" @click="emit('select', item)">
        <Icon
          :icon="getBuildStatus(item.result).icon"
          :color="getBuildStatus(item.result).color"
          :spin="item.result === 'BUILDING'"
          :size="18"
        />
        <span class="flex-1 min-w-0">
          <span class="block truncate">
            {{ item.name }}
            <span v-if="item.buildNumber" class="build-list__soft">#{{ item.buildNumber }}</span>
          </span>
          <span class="block truncate text-xs build-list__soft">
            {{ [item.projectName, item.deployEnv].filter(Boolean).join(' / ') || '未设置项目' }}
          </span>
        </span>
        <span class="text-right text-xs whitespace-nowrap">
          <span class="block">{{ getBuildStatus(item.result).label }}</span>
          <span class="block build-list__soft" :title="formatDuration(item.duration)">
            {{ item.startTime ? formatAgo(item.startTime) : '暂无构建' }}
          </span>
        </span>
      </button>
    </li>
  </ul>
  <Empty v-else :image="Empty.PRESENTED_IMAGE_SIMPLE" :description="emptyText" class="!my-10" />
</template>
<script lang="ts" setup>
  import { Empty } from 'ant-design-vue';
  import Icon from '@/components/Icon/Icon.vue';
  import type { DashboardBuild } from '@/api/dashboard';
  import { formatAgo, formatDuration, getBuildStatus } from '../dashboard.data';

  defineProps<{ items: DashboardBuild[]; emptyText: string }>();
  const emit = defineEmits<{ select: [item: DashboardBuild] }>();
</script>
<style lang="less" scoped>
  .build-list {
    margin: 0;
    padding: 0;
    list-style: none;

    &__item {
      display: flex;
      align-items: center;
      width: 100%;
      padding: 9px 8px;
      border: 0;
      border-radius: 6px;
      background: none;
      color: var(--text-color);
      text-align: left;
      cursor: pointer;
      gap: 12px;

      &:hover,
      &:focus-visible {
        outline: none;
        background: var(--fill-color);
      }
    }

    &__soft {
      color: var(--text-color-soft);
    }
  }
</style>
