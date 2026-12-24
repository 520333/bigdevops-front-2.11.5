<template>
  <Card class="h-full" :bodyStyle="{ paddingTop: '8px' }">
    <Tabs v-model:activeKey="activeKey">
      <template v-if="linkable" #rightExtra>
        <a-button type="link" size="small" @click="emit('more', activeKey)">查看全部</a-button>
      </template>
      <TabPane v-for="tab in tabs" :key="tab.key" :tab="`${tab.label} (${tab.orders.total})`">
        <ul v-if="tab.orders.items.length" class="order-list">
          <li v-for="item in tab.orders.items" :key="item.id" class="order-list__item">
            <button type="button" class="order-list__main" @click="emit('detail', item.id)">
              <span class="block truncate">{{ item.title }}</span>
              <span class="block truncate text-xs order-list__soft">
                {{ tab.key === 'mine' ? '' : `${item.creator || '未知用户'} · `
                }}{{ formatAgo(item.createTime) }}提交{{
                  tab.key === 'mine' && item.currentNode ? ` · 等待 ${item.currentNode}` : ''
                }}
              </span>
            </button>
            <Tag v-if="tab.key === 'mine'" :color="ORDER_STATUS[item.status]?.color">
              {{ ORDER_STATUS[item.status]?.label || item.status }}
            </Tag>
            <a-button v-else-if="linkable" type="link" size="small" @click="emit('more', tab.key)">
              去处理
            </a-button>
          </li>
        </ul>
        <Empty
          v-else
          :image="Empty.PRESENTED_IMAGE_SIMPLE"
          :description="tab.empty"
          class="!my-10"
        />
      </TabPane>
    </Tabs>
  </Card>
</template>
<script lang="ts" setup>
  import { computed, ref } from 'vue';
  import { Card, Empty, TabPane, Tabs, Tag } from 'ant-design-vue';
  import type { DashboardOverview } from '@/api/dashboard';
  import { formatAgo, ORDER_STATUS } from '../dashboard.data';

  const props = defineProps<{ data: DashboardOverview; linkable: boolean }>();
  const emit = defineEmits<{ detail: [id: number]; more: [tab: string] }>();

  const tabs = computed(() => [
    {
      key: 'Approval',
      label: '待我审批',
      orders: props.data.approval,
      empty: '没有等待你审批的工单',
    },
    { key: 'Action', label: '待我执行', orders: props.data.action, empty: '没有等待你执行的工单' },
    { key: 'mine', label: '我发起的', orders: props.data.mine, empty: '你还没有发起过工单' },
  ]);
  // 默认打开第一个有内容的标签
  const activeKey = ref(tabs.value.find((tab) => tab.orders.total)?.key || 'Approval');
</script>
<style lang="less" scoped>
  .order-list {
    margin: 0;
    padding: 0;
    list-style: none;

    &__item {
      display: flex;
      align-items: center;
      border-radius: 6px;
      gap: 8px;

      &:hover {
        background: var(--fill-color);
      }
    }

    &__main {
      flex: 1;
      min-width: 0;
      padding: 9px 8px;
      border: 0;
      border-radius: 6px;
      background: none;
      color: var(--text-color);
      text-align: left;
      cursor: pointer;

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
