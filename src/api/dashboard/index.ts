import { defHttp } from '@/utils/http/axios';

enum Api {
  Overview = '/api/dashboard/getOverviewData',
}

export interface DashboardTask {
  id: number;
  title: string;
  status: string;
  creator: string;
  currentNode: string;
  createTime: string;
}

export interface DashboardOrders {
  total: number;
  items: DashboardTask[];
}

export interface DashboardTrendDay {
  date: string;
  success: number;
  failure: number;
  other: number;
}

export interface DashboardBuild {
  jobId: number;
  instanceId: number;
  name: string;
  projectName: string;
  deployEnv: string;
  buildNumber: number;
  result: string;
  startTime: string | null;
  duration: number;
}

export interface DashboardOverview {
  isAdmin: boolean;
  admin?: { ecsTotal: number; k8sTotal: number; alertActive: number; alertUnclaimed: number };
  approval: DashboardOrders;
  action: DashboardOrders;
  mine: DashboardOrders;
  mineActive: number;
  serviceStatus: Record<string, number>;
  trend: DashboardTrendDay[];
  recentBuilds: DashboardBuild[];
  buildSyncedAt: number;
}

export const getDashboardOverview = (days: number) =>
  defHttp.get<DashboardOverview>({ url: Api.Overview, params: { days } });

/** 构建记录，最多 200 条 */
export const getDashboardBuilds = (params: {
  date?: string;
  jobId?: number;
  env?: string;
  project?: string;
}) => defHttp.get<DashboardBuild[]>({ url: Api.Overview, params: { view: 'builds', ...params } });

/** 当前处于某个状态的服务 */
export const getDashboardServices = (result: string) =>
  defHttp.get<DashboardBuild[]>({ url: Api.Overview, params: { view: 'services', result } });

export interface EfficiencyMetrics {
  success: number;
  failure: number;
  other: number;
  /** 百分比 */
  failureRate: number | null;
  /** 分钟 */
  leadTime: number | null;
  /** 分钟 */
  recoverTime: number | null;
}

export interface EfficiencyPoint extends EfficiencyMetrics {
  date: string;
}

export interface EfficiencyProject extends EfficiencyMetrics {
  project: string;
}

export interface EfficiencyService extends EfficiencyMetrics {
  jobId: number;
  name: string;
  projectName: string;
  deployEnv: string;
  duration: number | null;
  lastTime: string;
  lastResult: string;
}

export interface EfficiencyOverview {
  env: string;
  envs: string[];
  projects: string[];
  days: number;
  step: number;
  current: EfficiencyMetrics;
  previous: EfficiencyMetrics | null;
  trend: EfficiencyPoint[];
  byProject: EfficiencyProject[];
  services: EfficiencyService[];
  syncedAt: number;
}

/** 不传 env 时，后端优先选择生产环境 */
export const getEfficiency = (params: { days: number; env?: string; project?: string }) =>
  defHttp.get<EfficiencyOverview>({ url: Api.Overview, params: { view: 'efficiency', ...params } });
