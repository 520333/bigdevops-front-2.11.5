import { router } from '@/router';
import type { RouteLocationNormalized } from 'vue-router';
import { toRaw } from 'vue';
import { useMultipleTabStore } from '@/store/modules/multipleTab';
import { getLangKind, matchLang } from '../lang.data';

/** 目录筛选的特殊值：空字符串是全部，/ 是没有放进任何目录的服务 */
export const ALL_FOLDERS = '';
export const ROOT_FOLDER = '/';

export interface FolderItem {
  value: string;
  label: string;
  depth: number;
  count: number;
}

export interface BaselineFilter {
  instanceId?: number;
  folder: string;
  name?: string;
  /** frontend 或 backend，空的是全部 */
  kind?: string;
  deployEnv?: string;
  lang?: string;
}

/** 目录以外的筛选项，name 同时搜索服务名和仓库 */
export const FORM_FIELDS = ['name', 'deployEnv', 'kind', 'lang'] as const;

export const getJobStatus = (job: Recordable): string => job.status || 'NOT_BUILT';
export const getJobFolder = (job: Recordable): string => job.projectName || job.folder || '';

function inFolder(jobFolder: string, folder: string) {
  if (folder === ALL_FOLDERS) return true;
  if (folder === ROOT_FOLDER) return !jobFolder;
  return jobFolder === folder || jobFolder.startsWith(`${folder}/`);
}

const includes = (text: string | undefined, keyword?: string) =>
  !keyword || (text || '').toLowerCase().includes(keyword.trim().toLowerCase());

/** 按目录以外的条件筛选 */
export function matchForm(job: Recordable, filter: Partial<BaselineFilter>) {
  return (
    (includes(job.name, filter.name) || includes(job.gitRepo, filter.name)) &&
    (!filter.kind || getLangKind(job.lang) === filter.kind) &&
    (!filter.deployEnv || job.deployEnv === filter.deployEnv) &&
    (!filter.lang || matchLang(job.lang, filter.lang))
  );
}

export const matchFolder = (job: Recordable, folder: string) => inFolder(getJobFolder(job), folder);

/** 列出全部目录（包括上级目录），数量是符合其他筛选条件的服务数 */
export function buildFolders(jobs: Recordable[], matched: Recordable[]): FolderItem[] {
  const paths = new Set<string>();
  for (const job of jobs) {
    const parts = getJobFolder(job).split('/').filter(Boolean);
    parts.forEach((_, i) => paths.add(parts.slice(0, i + 1).join('/')));
  }
  const count = (folder: string) => matched.filter((job) => matchFolder(job, folder)).length;
  const list = [...paths]
    .map((value) => ({ value, parts: value.split('/') }))
    .sort((a, b) => {
      const i = a.parts.findIndex((part, index) => part !== b.parts[index]);
      if (i < 0 || b.parts[i] === undefined) return a.parts.length - b.parts.length;
      return a.parts[i].localeCompare(b.parts[i]);
    })
    .map(({ value, parts }) => ({
      value,
      label: parts[parts.length - 1],
      depth: parts.length - 1,
      count: count(value),
    }));
  if (jobs.some((job) => !getJobFolder(job))) {
    list.push({ value: ROOT_FOLDER, label: '根目录', depth: 0, count: count(ROOT_FOLDER) });
  }
  return [{ value: ALL_FOLDERS, label: '全部', depth: 0, count: matched.length }, ...list];
}

const STORAGE_KEY = 'CICD_BASELINE_SCOPE';
// 切换或刷新标签页会重新创建页面，条件跟着标签页保存；标签关掉后就不再保留
const tabFilters = new WeakMap<object, BaselineFilter>();

function findTab(fullPath: string) {
  return toRaw(useMultipleTabStore().getTabList.find((tab) => tab.fullPath === fullPath));
}

export function parseQuery(query: Recordable): BaselineFilter {
  const filter: BaselineFilter = {
    instanceId: Number(query.instanceId) || undefined,
    folder: query.folder ? String(query.folder) : ALL_FOLDERS,
  };
  for (const key of FORM_FIELDS) filter[key] = query[key] ? String(query[key]) : undefined;
  return filter;
}

/** 打开页面时的条件：标签页离开前的条件 > 地址里的条件 > 上次选的实例和目录 */
export function getInitialFilter({ query, fullPath }: RouteLocationNormalized): BaselineFilter {
  const tab = findTab(fullPath);
  const kept = tab && tabFilters.get(tab);
  if (kept && !window.history.state?.applyQuery) return kept;
  if (query.instanceId) return parseQuery(query);
  try {
    const last = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return parseQuery({ instanceId: last.instanceId, folder: last.folder });
  } catch {
    return parseQuery({});
  }
}

export function keepTabFilter(fullPath: string, filter: BaselineFilter) {
  const tab = findTab(fullPath);
  if (tab && filter.instanceId) tabFilters.set(tab, filter);
}

/**
 * 把条件写进地址并记住实例和目录。
 * 页面按完整地址缓存，用 router.replace 会重新创建页面，所以只改浏览器地址。
 */
export function saveFilter(path: string, filter: BaselineFilter) {
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(filter)) if (value) query[key] = String(value);
  const { applyQuery: _, ...state } = window.history.state || {};
  window.history.replaceState(state, '', router.resolve({ path, query }).href);
  const { instanceId, folder } = filter;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ instanceId, folder }));
}
