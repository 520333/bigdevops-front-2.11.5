import type { EfficiencyMetrics } from '@/api/dashboard';

export type MetricKey = 'success' | 'leadTime' | 'failureRate' | 'recoverTime';

interface Metric {
  key: MetricKey;
  title: string;
  icon: string;
  /** 指标怎么算，鼠标停留时显示 */
  tip: string;
  /** 数值上升是好事还是坏事 */
  higherIsBetter: boolean;
}

export const METRICS: Metric[] = [
  {
    key: 'success',
    title: '部署频率',
    icon: 'lucide:rocket',
    tip: '成功的构建次数。服务基线的一次构建算一次部署',
    higherIsBetter: true,
  },
  {
    key: 'leadTime',
    title: '前置时间',
    icon: 'lucide:timer',
    tip: '从最早一次未上线的代码提交，到部署成功用了多久，取中位数',
    higherIsBetter: false,
  },
  {
    key: 'failureRate',
    title: '部署失败率',
    icon: 'lucide:circle-x',
    tip: '失败 ÷（成功 + 失败），不含已中止和不稳定的构建',
    higherIsBetter: false,
  },
  {
    key: 'recoverTime',
    title: '恢复时间',
    icon: 'lucide:heart-pulse',
    tip: '同一个服务从部署失败，到再次部署成功用了多久，取中位数',
    higherIsBetter: false,
  },
];

const round = (value: number) => Math.round(value * 10) / 10;

export function formatMinutes(value: number | null): string {
  if (value === null) return '-';
  if (value < 1) return '不到 1 分钟';
  if (value < 60) return `${Math.round(value)} 分钟`;
  if (value < 24 * 60) return `${round(value / 60)} 小时`;
  return `${round(value / 60 / 24)} 天`;
}

export const formatRate = (value: number | null) => (value === null ? '-' : `${round(value)}%`);

/** 部署频率：每天不到 1 次时按每周计 */
export function formatFrequency(count: number, days: number): string {
  if (!count) return '0 次';
  const perDay = count / days;
  return perDay >= 1 ? `${round(perDay)} 次/天` : `${round(perDay * 7)} 次/周`;
}

export function formatMetric(key: MetricKey, value: number | null): string {
  if (key === 'success') return `${value ?? 0} 次`;
  return key === 'failureRate' ? formatRate(value) : formatMinutes(value);
}

export interface Change {
  text: string;
  /** 变好为 true，变差为 false，没有变化或无法比较为 undefined */
  better?: boolean;
}

export function compareMetric(
  { key, higherIsBetter }: Metric,
  current: EfficiencyMetrics,
  previous: EfficiencyMetrics | null,
): Change {
  const now = current[key];
  const before = previous?.[key] ?? null;
  if (now === null || before === null) return { text: '暂无上期数据' };
  // 失败率本身是百分比，直接比较差值；其他指标比较变化幅度
  const isRate = key === 'failureRate';
  if (!isRate && !before) return { text: now ? '上期为 0' : '与上期持平' };
  const diff = isRate ? round(now - before) : Math.round(((now - before) / before) * 100);
  if (!diff) return { text: '与上期持平' };
  return {
    text: `比上期${diff > 0 ? '上升' : '下降'} ${Math.abs(diff)}${isRate ? ' 个百分点' : '%'}`,
    better: diff > 0 === higherIsBetter,
  };
}
