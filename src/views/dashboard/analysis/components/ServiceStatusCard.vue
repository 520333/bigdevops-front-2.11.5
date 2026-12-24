<template>
  <Card title="服务当前状态" class="h-full">
    <template v-if="total">
      <div class="mb-3">
        共 <b class="text-lg">{{ total }}</b> 个服务
      </div>
      <div class="status-bar" aria-hidden="true">
        <span
          v-for="row in rows"
          :key="row.key"
          :style="{ flexGrow: row.count, background: row.color }"
        ></span>
      </div>
      <button
        v-for="row in rows"
        :key="row.key"
        type="button"
        class="status-row"
        @click="emit('select', row.key)"
      >
        <Icon :icon="row.icon" :color="row.color" :size="18" />
        <span class="flex-1">{{ row.label }}</span>
        <b>{{ row.count }}</b>
        <Icon icon="lucide:chevron-right" :size="14" class="status-row__arrow" />
      </button>
    </template>
    <Empty
      v-else
      :image="Empty.PRESENTED_IMAGE_SIMPLE"
      description="没有可查看的服务"
      class="!my-16"
    />
  </Card>
</template>
<script lang="ts" setup>
  import { computed } from 'vue';
  import { Card, Empty } from 'ant-design-vue';
  import Icon from '@/components/Icon/Icon.vue';
  import { BUILD_STATUS, getBuildStatus } from '../dashboard.data';

  const props = defineProps<{ status: Record<string, number> }>();
  const emit = defineEmits<{ select: [result: string] }>();

  // 按需要关注的程度排序，失败在最前
  const rows = computed(() => {
    const keys = [...new Set([...Object.keys(BUILD_STATUS), ...Object.keys(props.status)])];
    return keys
      .filter((key) => props.status[key])
      .map((key) => ({ key, count: props.status[key], ...getBuildStatus(key) }));
  });
  const total = computed(() => rows.value.reduce((sum, row) => sum + row.count, 0));
</script>
<style lang="less" scoped>
  .status-bar {
    display: flex;
    height: 10px;
    margin-bottom: 12px;
    gap: 2px;

    span {
      min-width: 4px;
      border-radius: 2px;
    }
  }

  .status-row {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 10px 8px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--text-color);
    text-align: left;
    cursor: pointer;
    gap: 10px;

    &__arrow {
      color: var(--text-color-soft);
    }

    &:hover,
    &:focus-visible {
      outline: none;
      background: var(--fill-color);
    }
  }
</style>
