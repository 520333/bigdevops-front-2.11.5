import type { AppRouteRecordRaw } from '@/router/types';

// 一级菜单图标，key 为菜单的 name。
// 图标名要完整写在这里，构建时才会打包进前端，内网环境也能显示
const MENU_ICONS: Record<string, { origin: string; icon: string }> = {
  Dashboard: { origin: 'ant-design:dashboard-outlined', icon: 'lucide:house' },
  ServiceTree: { origin: 'ant-design:database-outlined', icon: 'lucide:server' },
  WorkOrder: { origin: 'ant-design:reconciliation-outlined', icon: 'lucide:ticket' },
  JobExec: { origin: 'ant-design:thunderbolt-outlined', icon: 'lucide:square-terminal' },
  Monitor: { origin: 'ant-design:dashboard-outlined', icon: 'lucide:activity' },
  K8sManagement: { origin: 'ant-design:kubernetes-outlined', icon: 'lucide:box' },
  CiCdManagement: { origin: 'ant-design:rocket-filled', icon: 'lucide:rocket' },
  ConfigCenter: { origin: 'ant-design:control-outlined', icon: 'lucide:sliders-horizontal' },
  CodeManagement: { origin: 'ant-design:gitlab-filled', icon: 'lucide:git-branch' },
  DORAManagement: { origin: 'ant-design:line-chart-outlined', icon: 'lucide:chart-column' },
  ArtifactoryManagement: { origin: 'ant-design:folder-open-outlined', icon: 'lucide:package' },
  System: { origin: 'ant-design:setting-outlined', icon: 'lucide:settings' },
};

/** 一级菜单仍是初始图标时换成统一的细线图标，在菜单管理里改过的保持不变 */
export function resolveMenuIcon(name?: string, icon?: string) {
  const item = MENU_ICONS[name || ''];
  return item && (!icon || icon === item.origin) ? item.icon : icon;
}

/** 工作台只有一个页面时，点一级菜单直接打开，不再展开下级 */
export function flattenDashboardMenu(routes: AppRouteRecordRaw[]) {
  const dashboard = routes.find((route) => route.name === 'Dashboard');
  const children = dashboard?.children?.filter((child) => !child.meta?.hideMenu) || [];
  if (!dashboard?.meta || children.length !== 1 || !children[0].meta) return;
  dashboard.meta.hideChildrenInMenu = true;
  children[0].meta.currentActiveMenu = dashboard.path;
}
