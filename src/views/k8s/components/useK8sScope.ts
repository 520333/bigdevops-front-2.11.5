import { onMounted, onUnmounted, ref } from 'vue';
import { getClusterForSelect, getK8sNamespaceList } from '@/api/demo/system';

const STORAGE_KEY = 'K8S_SCOPE';
const DEFAULT_NAMESPACE = 'default';
const ALL = { label: '全部命名空间', value: '' };

interface Scope {
  cluster: string;
  /** 没有值表示还没选过，空字符串表示选了全部 */
  namespace?: string;
}

/** 上次选择的集群和命名空间，各个 K8s 页面共用，切换页面时不用重新选 */
export function getLastScope(): Scope {
  try {
    return { cluster: '', ...JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return { cluster: '' };
  }
}

/** 不传命名空间时，同一个集群保留之前选的，换了集群就不保留 */
export function saveScope(cluster: string, namespace?: string) {
  const last = getLastScope();
  if (cluster === last.cluster) namespace ??= last.namespace;
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ cluster, namespace }));
}

interface Options {
  /** 从其他页面跳转过来时带的条件，优先于上次的选择 */
  initial?: { cluster?: string; namespace?: string; keyword?: string };
  /** 切换集群或命名空间时先清空列表，避免误操作旧集群的资源 */
  clear: () => void;
  load: () => Promise<any>;
}

export function useK8sScope({ initial = {}, clear, load }: Options) {
  const selectedCluster = ref('');
  const selectedNamespace = ref('');
  const keyword = ref(initial.keyword || '');
  const clusterOptions = ref<{ label: string; value: string }[]>([]);
  const namespaceOptions = ref<{ label: string; value: string }[]>([]);
  let left = false;
  onUnmounted(() => (left = true));

  async function loadNamespaces(want = DEFAULT_NAMESPACE) {
    const cluster = selectedCluster.value;
    let list: string[] = [];
    try {
      const res: any = await getK8sNamespaceList({ clusterName: cluster });
      list = Array.isArray(res) ? res : res?.items || [];
    } catch (e) {
      console.error(e);
    }
    if (cluster !== selectedCluster.value || left) return false;
    namespaceOptions.value = [ALL, ...list.map((ns) => ({ label: ns, value: ns }))];
    // 第一次打开默认 default；选过全部时 want 是空字符串；集群里没有 default 时显示全部
    selectedNamespace.value =
      want && ([want, DEFAULT_NAMESPACE].find((ns) => list.includes(ns)) || '');
    return true;
  }

  async function refresh() {
    // 命名空间列表没加载出来时显示的全部不是用户选的，不记住
    const loaded = namespaceOptions.value.length > 1;
    saveScope(selectedCluster.value, loaded ? selectedNamespace.value : undefined);
    await load();
  }

  async function handleClusterChange() {
    clear();
    if (await loadNamespaces()) await refresh();
  }

  async function handleNamespaceChange() {
    clear();
    await refresh();
  }

  onMounted(async () => {
    try {
      const res: any = await getClusterForSelect();
      const list: any[] = Array.isArray(res) ? res : res?.items || [];
      clusterOptions.value = list.map((item) =>
        typeof item === 'object'
          ? {
              label: item.label || item.value || item.nameZh || item.name,
              value: item.value || item.name || item.label,
            }
          : { label: item, value: item },
      );
    } catch (e) {
      console.error(e);
    }
    if (!clusterOptions.value.length || left) return;
    const has = (value?: string) => clusterOptions.value.some((item) => item.value === value);
    const last = getLastScope();
    let namespace = initial.namespace;
    if (has(initial.cluster)) {
      selectedCluster.value = initial.cluster!;
    } else {
      selectedCluster.value = has(last.cluster) ? last.cluster : clusterOptions.value[0].value;
      if (selectedCluster.value === last.cluster) namespace ??= last.namespace;
    }
    if (await loadNamespaces(namespace)) await refresh();
  });

  return {
    selectedCluster,
    selectedNamespace,
    keyword,
    clusterOptions,
    namespaceOptions,
    handleClusterChange,
    handleNamespaceChange,
  };
}
