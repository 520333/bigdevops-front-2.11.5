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

/** 某天的构建记录 */
export const getDashboardBuilds = (date: string) =>
  defHttp.get<DashboardBuild[]>({ url: Api.Overview, params: { view: 'builds', date } });

/** 当前处于某个状态的服务 */
export const getDashboardServices = (result: string) =>
  defHttp.get<DashboardBuild[]>({ url: Api.Overview, params: { view: 'services', result } });
