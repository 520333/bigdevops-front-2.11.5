<template>
  <Card title="构建趋势" class="h-full">
    <template #extra>
      <Segmented
        :value="days"
        :options="[
          { label: '近 7 天', value: 7 },
          { label: '近 30 天', value: 30 },
        ]"
        @change="(value) => emit('update:days', Number(value))"
      />
    </template>
    <div class="mb-2 flex flex-wrap items-baseline gap-x-6 gap-y-1">
      <span>
        共构建 <b class="text-lg">{{ summary.total }}</b> 次
      </span>
      <span title="成功 ÷（成功 + 失败），不含已中止和不稳定的构建">
        成功率 <b class="text-lg">{{ summary.rate }}</b>
      </span>
      <span class="text-xs trend-soft">{{ syncText }}</span>
    </div>
    <div class="relative">
      <div ref="chartRef" class="w-full h-260px"></div>
      <div v-if="!summary.total" class="absolute inset-0 flex items-center justify-center trend-empty">
        <Empty :image="Empty.PRESENTED_IMAGE_SIMPLE" description="这段时间没有构建记录" />
      </div>
    </div>
    <div v-if="summary.total" class="mt-1 text-xs trend-soft">点击某一天，查看当天的构建</div>
  </Card>
</template>
<script lang="ts" setup>
  import { computed, ref, Ref, watch } from 'vue';
  import { Card, Empty, Segmented } from 'ant-design-vue';
  import { useECharts } from '@/hooks/web/useECharts';
  import type { DashboardTrendDay } from '@/api/dashboard';
  import { BUILD_COLORS, formatAgo } from '../dashboard.data';

  const props = defineProps<{ trend: DashboardTrendDay[]; days: number; syncedAt: number }>();
  const emit = defineEmits<{ 'update:days': [days: number]; select: [date: string] }>();

  const chartRef = ref<HTMLDivElement | null>(null);
  const { setOptions } = useECharts(chartRef as Ref<HTMLDivElement>, 'default', (chart) => {
    // 整列都可以点，不要求点中柱子
    const dayAt = (e: { offsetX: number; offsetY: number }) => {
      const point = [e.offsetX, e.offsetY];
      if (!props.trend.length || !chart.containPixel('grid', point)) return undefined;
      const day = props.trend[chart.convertFromPixel('grid', point)[0]];
      return day && day.success + day.failure + day.other > 0 ? day : undefined;
    };
    chart.getZr().on('click', (e) => {
      const day = dayAt(e);
      day && emit('select', day.date);
    });
    chart.getZr().on('mousemove', (e) => {
      chart.getZr().setCursorStyle(dayAt(e) ? 'pointer' : 'default');
    });
  });

  const summary = computed(() => {
    const sum = (key: 'success' | 'failure' | 'other') =>
      props.trend.reduce((total, day) => total + day[key], 0);
    const [success, failure, other] = [sum('success'), sum('failure'), sum('other')];
    const judged = success + failure;
    return {
      total: judged + other,
      rate: judged ? `${Math.floor((success / judged) * 1000) / 10}%` : '-',
    };
  });

  const syncText = computed(() =>
    props.syncedAt
      ? `${formatAgo(props.syncedAt)}从 Jenkins 同步`
      : '还没有从 Jenkins 同步，请检查 Jenkins 实例是否连接正常',
  );

  const SERIES = [
    { key: 'success', name: '成功', color: BUILD_COLORS.success },
    { key: 'failure', name: '失败', color: BUILD_COLORS.failure },
    { key: 'other', name: '其他', color: BUILD_COLORS.other },
  ] as const;

  watch(
    () => props.trend,
    (trend) => {
      setOptions({
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { data: SERIES.map((s) => s.name), right: 0, top: 0, icon: 'roundRect', itemWidth: 12 },
        grid: { left: 0, right: 0, top: 36, bottom: 4, containLabel: true },
        xAxis: {
          type: 'category',
          data: trend.map((day) => day.date.slice(5)),
          axisTick: { show: false },
          axisLabel: { color: '#8b949e' },
        },
        yAxis: { type: 'value', minInterval: 1, axisLabel: { color: '#8b949e' } },
        series: SERIES.map((s) => ({
          name: s.name,
          type: 'bar',
          stack: 'build',
          barMaxWidth: 24,
          itemStyle: { color: s.color, borderRadius: 2 },
          data: trend.map((day) => day[s.key]),
        })),
      });
    },
    { immediate: true },
  );
</script>
<style lang="less" scoped>
  .trend-soft {
    color: var(--text-color-soft);
  }

  .trend-empty {
    background: var(--component-background-color);
  }
</style>
