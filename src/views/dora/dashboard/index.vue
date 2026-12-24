<template>
  <EfficiencyPage
    title="效能看板"
    :data="data"
    :loading="loading"
    :errorText="errorText"
    @reload="reload"
  >
    <template v-if="data">
      <Row :gutter="[16, 16]" class="!mb-4">
        <Col v-for="metric in METRICS" :key="metric.key" :lg="6" :sm="12" :xs="24">
          <MetricCard
            :title="metric.title"
            :icon="metric.icon"
            :tip="metric.tip"
            :value="
              metric.key === 'success'
                ? formatFrequency(data.current.success, data.days)
                : formatMetric(metric.key, data.current[metric.key])
            "
            :change="compareMetric(metric, data.current, data.previous)"
            :active="metric.key === metricKey"
            @click="metricKey = metric.key"
          />
        </Col>
      </Row>

      <MetricTrend :data="data" :metricKey="metricKey" class="!mb-4" />

      <Card title="项目对比">
        <template #extra>
          <a-button
            v-if="efficiencyFilter.project"
            type="link"
            size="small"
            @click="efficiencyFilter.project = ''"
          >
            查看全部项目
          </a-button>
          <span v-else class="text-xs project-soft">点击项目，只看它的数据</span>
        </template>
        <Table
          size="middle"
          rowKey="project"
          :columns="columns"
          :dataSource="data.byProject"
          :pagination="
            data.byProject.length > 10 ? { pageSize: 10, showSizeChanger: false } : false
          "
          :scroll="{ x: 640 }"
          :locale="{ emptyText: '这段时间没有部署记录' }"
        >
          <template #bodyCell="{ column, record }">
            <a-button
              v-if="column.key === 'project' && record.project"
              type="link"
              size="small"
              class="!px-0"
              @click="efficiencyFilter.project = record.project"
            >
              {{ record.project }}
            </a-button>
            <span v-else-if="column.key === 'project'">未设置项目</span>
          </template>
        </Table>
      </Card>
    </template>
  </EfficiencyPage>
</template>
<script lang="ts" setup>
  import { ref } from 'vue';
  import { Card, Col, Row, Table } from 'ant-design-vue';
  import type { EfficiencyProject } from '@/api/dashboard';
  import {
    compareMetric,
    formatFrequency,
    formatMetric,
    METRICS,
    MetricKey,
  } from '../efficiency.data';
  import { efficiencyFilter, useEfficiency } from '../useEfficiency';
  import EfficiencyPage from '../components/EfficiencyPage.vue';
  import MetricCard from '../components/MetricCard.vue';
  import MetricTrend from '../components/MetricTrend.vue';

  defineOptions({ name: 'EffDashboard' });

  const { data, loading, errorText, reload } = useEfficiency();
  const metricKey = ref<MetricKey>('success');

  const columns = [
    { title: '项目', key: 'project', dataIndex: 'project' },
    ...METRICS.map(({ key, title }) => ({
      title: key === 'success' ? '部署次数' : title,
      key,
      dataIndex: key,
      align: 'right' as const,
      customRender: ({ text }: { text: number | null }) => formatMetric(key, text),
      sorter: (a: EfficiencyProject, b: EfficiencyProject) => (a[key] ?? -1) - (b[key] ?? -1),
    })),
  ];
</script>
<style lang="less" scoped>
  .project-soft {
    color: var(--text-color-soft);
  }
</style>
