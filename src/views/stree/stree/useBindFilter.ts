import { computed, reactive, ref, watch, type Ref } from 'vue';
import { getStreeNodeSelect } from '@/api/demo/system';

const VENDOR_NAMES: Record<string, string> = {
  self: '自建',
  idc: '自建',
  aws: 'AWS',
  aliyun: '阿里云',
  tencent: '腾讯云',
  huawei: '华为云',
  godaddy: 'GoDaddy',
  dynadot: 'Dynadot',
};

const vendorName = (item: any) => {
  const vendor = item.Vendor || item.vendor || '';
  return VENDOR_NAMES[vendor] || vendor;
};

const toOptions = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort().map((value) => ({ label: value, value }));

// 关联弹窗共用的筛选条件和已绑定节点信息
export function useBindFilter(rawList: Ref<any[]>, targetNode: Ref<any>, pagination: any) {
  const filter = reactive({
    unboundOnly: false,
    vendor: undefined as string | undefined,
    account: undefined as string | undefined,
  });
  const nodePaths = ref<Record<number, string>>({});

  const vendorOptions = computed(() => toOptions(rawList.value.map(vendorName)));
  const accountOptions = computed(() => toOptions(rawList.value.map((i) => i.account_name)));

  const candidates = computed(() =>
    rawList.value.filter(
      (item) =>
        (!filter.unboundOnly || !item.bind_nodes?.length) &&
        (!filter.vendor || vendorName(item) === filter.vendor) &&
        (!filter.account || item.account_name === filter.account),
    ),
  );

  watch(filter, () => (pagination.current = 1));

  const resetFilter = () =>
    Object.assign(filter, { unboundOnly: false, vendor: undefined, account: undefined });

  // 接口里的绑定节点只有名称，不同项目下常有同名节点，要另取完整路径
  const loadNodePaths = async () => {
    try {
      const nodes: any[] = (await getStreeNodeSelect()) || [];
      nodePaths.value = Object.fromEntries(nodes.map((n) => [n.id, n.nodePath]));
    } catch (e) {
      console.error('获取节点路径失败', e);
    }
  };

  const isBoundHere = (record: any) =>
    !!record.bind_nodes?.some((node: any) => node.id === targetNode.value.id);

  return {
    filter,
    nodePaths,
    vendorOptions,
    accountOptions,
    candidates,
    resetFilter,
    loadNodePaths,
    isBoundHere,
  };
}
