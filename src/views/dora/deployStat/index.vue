<template>
  <EfficiencyPage
    title="部署统计"
    :data="data"
    :loading="loading"
    :errorText="errorText"
    @reload="reload"
  >
    <template v-if="data">
      <BuildTrend
        title="部署次数"
        class="!mb-4"
        :trend="data.trend"
        :step="data.step"
        :clickable="data.step === 1"
        @select="openDay"
      />

      <Card title="服务明细">
        <template #extra>
          <Input v-model:value="keyword" allowClear placeholder="搜索服务" class="!w-52" />
        </template>
        <Table
          size="middle"
          rowKey="jobId"
          class="service-table"
          :columns="columns"
          :dataSource="services"
          :pagination="{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }"
          :scroll="{ x: 860 }"
          :locale="{ emptyText: '没有符合条件的服务' }"
          :customRow="(record) => ({ onClick: () => openService(record as EfficiencyService) })"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'name'">
              <div>{{ record.name }}</div>
              <div class="text-xs service-soft">
                {{
                  [record.projectName, record.deployEnv].filter(Boolean).join(' / ') || '未设置项目'
                }}
              </div>
            </template>
            <span v-else-if="column.key === 'lastTime'" class="inline-flex items-center gap-2">
              <Icon
                :icon="getBuildStatus(record.lastResult).icon"
                :color="getBuildStatus(record.lastResult).color"
                :size="16"
              />
              {{ getBuildStatus(record.lastResult).label }} · {{ formatAgo(record.lastTime) }}
            </span>
          </template>
        </Table>
      </Card>
    </template>
    <BuildDrawer ref="buildDrawerRef" />
  </EfficiencyPage>
</template>
<script lang="ts" setup>
  import { computed, ref } from 'vue';
  import { Card, Input, Table } from 'ant-design-vue';
  import Icon from '@/components/Icon/Icon.vue';
  import { EfficiencyService, getDashboardBuilds } from '@/api/dashboard';
  import {
    formatAgo,
    formatDuration,
    getBuildStatus,
  } from '@/views/dashboard/analysis/dashboard.data';
  import BuildDrawer from '@/views/dashboard/analysis/components/BuildDrawer.vue';
  import BuildTrend from '@/views/dashboard/analysis/components/BuildTrend.vue';
  import { formatRate } from '../efficiency.data';
  import { efficiencyFilter, useEfficiency } from '../useEfficiency';
  import EfficiencyPage from '../components/EfficiencyPage.vue';

  defineOptions({ name: 'DeployStat' });

  const { data, loading, errorText, reload } = useEfficiency();
  const buildDrawerRef = ref<InstanceType<typeof BuildDrawer>>();
  const keyword = ref('');

  const services = computed(() => {
    const text = keyword.value.trim().toLowerCase();
    return (data.value?.services || []).filter((item) =>
      `${item.projectName}/${item.name}`.toLowerCase().includes(text),
    );
  });

  type NumberKey = 'success' | 'failure' | 'failureRate' | 'duration';
  const numberColumn = (
    title: string,
    key: NumberKey,
    format: (value: any) => string | number,
  ) => ({
    title,
    key,
    dataIndex: key,
    align: 'right' as const,
    customRender: ({ text }: { text: number | null }) => format(text),
    sorter: (a: EfficiencyService, b: EfficiencyService) => (a[key] ?? -1) - (b[key] ?? -1),
  });
  const columns = [
    { title: '服务', key: 'name', dataIndex: 'name' },
    numberColumn('成功', 'success', (value) => value),
    numberColumn('失败', 'failure', (value) => value),
    numberColumn('失败率', 'failureRate', formatRate),
    numberColumn('通常耗时', 'duration', (value) => formatDuration(value) || '-'),
    {
      title: '最近一次',
      key: 'lastTime',
      dataIndex: 'lastTime',
      width: 200,
      sorter: (a: EfficiencyService, b: EfficiencyService) =>
        new Date(a.lastTime).getTime() - new Date(b.lastTime).getTime(),
    },
  ];

  function openDay(date: string) {
    const env = data.value?.env || undefined;
    const project = efficiencyFilter.project || undefined;
    buildDrawerRef.value?.open(
      `${date} 的部署`,
      () => getDashboardBuilds({ date, env, project }),
      true,
    );
  }

  function openService(item: EfficiencyService) {
    buildDrawerRef.value?.open(
      `${item.name} 的部署记录`,
      () => getDashboardBuilds({ jobId: item.jobId }),
      true,
    );
  }
</script>
<style lang="less" scoped>
  .service-soft {
    color: var(--text-color-soft);
  }

  .service-table :deep(.ant-table-tbody > tr.ant-table-row) {
    cursor: pointer;
  }
</style>
