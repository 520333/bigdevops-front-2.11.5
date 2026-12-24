import dayjs from 'dayjs';
import type { Router } from 'vue-router';

// 成功和失败的明暗不同，色弱用户也能区分
export const BUILD_COLORS = {
  success: '#45a88c',
  failure: '#d03050',
  building: '#d99a1c',
  other: '#a8a69d',
};

interface BuildStatus {
  label: string;
  color: string;
  /** 标签颜色 */
  tag: string;
  icon: string;
}

export const BUILD_STATUS: Record<string, BuildStatus> = {
  FAILURE: { label: '失败', color: BUILD_COLORS.failure, tag: 'error', icon: 'lucide:circle-x' },
  BUILDING: { label: '构建中', color: BUILD_COLORS.building, tag: 'processing', icon: 'lucide:loader' },
  UNSTABLE: { label: '不稳定', color: BUILD_COLORS.other, tag: 'warning', icon: 'lucide:circle-alert' },
  ABORTED: { label: '已中止', color: BUILD_COLORS.other, tag: 'default', icon: 'lucide:circle-slash' },
  SUCCESS: { label: '成功', color: BUILD_COLORS.success, tag: 'success', icon: 'lucide:circle-check' },
  NOT_BUILT: { label: '未构建', color: BUILD_COLORS.other, tag: 'default', icon: 'lucide:circle-dashed' },
};

export function getBuildStatus(result: string): BuildStatus {
  return BUILD_STATUS[result] || { ...BUILD_STATUS.UNSTABLE, label: result };
}

export const ORDER_STATUS: Record<string, { label: string; color: string }> = {
  pendingApproval: { label: '审批中', color: 'processing' },
  pendingAction: { label: '待执行', color: 'warning' },
  finished: { label: '已完成', color: 'success' },
  approvalReject: { label: '已驳回', color: 'error' },
};

export function formatAgo(time?: string | number | null): string {
  if (!time) return '-';
  const minutes = dayjs().diff(time, 'minute');
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 小时前`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / 60 / 24)} 天前`;
  return dayjs(time).format('YYYY-MM-DD');
}

export function formatDuration(ms: number): string {
  if (!ms) return '';
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} 秒` : `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
}

/** 当前用户是否有这个页面的菜单 */
export function canVisitPath(router: Router, path: string): boolean {
  const { matched } = router.resolve(path);
  return matched.length > 0 && !matched.some((route) => route.path.startsWith('/:path'));
}
