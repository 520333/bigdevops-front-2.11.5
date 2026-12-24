<template>
  <Card :title="`${metric.title}趋势`">
    <template #extra>
      <span class="text-xs metric-soft">{{ data.step === 7 ? '按周统计' : '按天统计' }}</span>
    </template>
    <div class="relative">
      <div ref="chartRef" class="w-full h-280px"></div>
      <div v-if="!hasData" class="absolute inset-0 flex items-center justify-center metric-empty">
        <Empty :image="Empty.PRESENTED_IMAGE_SIMPLE" description="这段时间没有可统计的数据" />
      </div>
    </div>
  </Card>
</template>
<script lang="ts" setup>
  import { computed, ref, Ref, watch } from 'vue';
  import { Card, Empty } from 'ant-design-vue';
  import { useECharts } from '@/hooks/web/useECharts';
  import type { EfficiencyOverview } from '@/api/dashboard';
  import { formatMetric, METRICS, MetricKey } from '../efficiency.data';

  const props = defineProps<{ data: EfficiencyOverview; metricKey: MetricKey }>();

  const chartRef = ref<HTMLDivElement | null>(null);
  const { setOptions } = useECharts(chartRef as Ref<HTMLDivElement>);

  const metric = computed(() => METRICS.find((item) => item.key === props.metricKey)!);
  const values = computed(() => props.data.trend.map((point) => point[props.metricKey]));
  const hasData = computed(() =>
    values.value.some((value) => value !== null && (props.metricKey !== 'success' || value > 0)),
  );

  watch(
    [values, metric],
    () => {
      const { key, title } = metric.value;
      const isCount = key === 'success';
      const isTime = key === 'leadTime' || key === 'recoverTime';
      const { trend, step } = props.data;
      // 时间类指标按量级选单位，避免坐标轴出现很大的分钟数
      const max = Math.max(0, ...values.value.map((value) => value ?? 0));
      const [unit, divisor] =
        max >= 48 * 60 ? ['天', 24 * 60] : max >= 120 ? ['小时', 60] : ['分钟', 1];
      setOptions({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: isCount ? 'shadow' : 'line' },
          formatter: (params: any) => {
            const index = params[0].dataIndex;
            const point = trend[index];
            const day = step === 7 ? `${point.date} 起的一周` : point.date;
            return `${day}<br/>${title}：<b>${formatMetric(key, point[key])}</b>`;
          },
        },
        grid: { left: 0, right: 12, top: 32, bottom: 0, containLabel: true },
        xAxis: {
          type: 'category',
          boundaryGap: isCount,
          data: trend.map((point) => point.date.slice(5)),
          axisTick: { show: false },
          axisLabel: { color: '#8b949e' },
        },
        yAxis: {
          type: 'value',
          name: isTime ? unit : isCount ? '次' : '%',
          nameTextStyle: { color: '#8b949e', align: 'left' },
          minInterval: isCount ? 1 : undefined,
          axisLabel: { color: '#8b949e' },
        },
        series: [
          {
            name: title,
            type: isCount ? 'bar' : 'line',
            barMaxWidth: 24,
            // 没有部署的日子没有数值，连线跨过去，不画成 0
            connectNulls: true,
            symbolSize: 8,
            itemStyle: { color: '#1890ff', borderRadius: isCount ? [4, 4, 0, 0] : 0 },
            lineStyle: { width: 2 },
            data: values.value.map((value) =>
              value === null ? null : Math.round((isTime ? value / divisor : value) * 10) / 10,
            ),
          },
        ],
      } as any);
    },
    { immediate: true },
  );
</script>
<style lang="less" scoped>
  .metric-soft {
    color: var(--text-color-soft);
  }

  .metric-empty {
    background: var(--component-background-color);
  }
</style>
