import { computed, h, nextTick, onMounted, ref, watch } from 'vue';
import { useTable, type BasicTableProps } from '@/components/Table';
import { fetchResourceByNode } from '@/api/demo/system';
import type { FormSchema } from '@/components/Form';
import { jsonToSheetXlsx } from '@/components/Excel';
import { useMessage } from '@/hooks/web/useMessage';

export const resourceTableProps = {
  nodeId: { type: [Number, String], required: true },
  refreshKey: { type: Number, default: 0 },
  // 能否勾选解绑
  selectable: { type: Boolean, default: false },
  // 从搜索框定位过来时要预填的关键字，用过后清空
  locateKeyword: { type: String, default: '' },
};

export const resourceTableEmits = ['unbound', 'update:locateKeyword'];

const EXPORT_PAGE_SIZE = 500;

interface Options {
  resourceType: 'ecs' | 'elb' | 'rds' | 'dns';
  // 数量单位，如「台主机」
  unit: string;
  schemas: FormSchema[];
  table: Partial<BasicTableProps>;
  getName: (record: any) => string;
  // 导出的文件名前缀和每行内容
  exportName: string;
  toExportRow: (record: any) => Record<string, any>;
  unbind: (data: { node_id: number | string; resource_ids: string[] }) => Promise<any>;
}

// 四个资源列表共用的逻辑：按节点加载、勾选解绑、搜索定位
export function useResourceTable(props: any, emit: any, options: Options) {
  const { createMessage, createConfirm } = useMessage();
  const selectedCount = ref(0);
  const exporting = ref(false);
  // 最近一次查询用的条件，导出时沿用，和页面上看到的一致
  let lastParams: Recordable = {};

  const [register, { reload, getForm, getSelectRows, clearSelectedRowKeys }] = useTable({
    api: fetchResourceByNode,
    useSearchForm: true,
    formConfig: { labelWidth: 80, schemas: options.schemas, autoSubmitOnEnter: true },
    beforeFetch: (params) => {
      params.resourceType = options.resourceType;
      params.nodeId = props.nodeId;
      lastParams = { ...params };
      return params;
    },
    pagination: {
      pageSize: 20,
      showSizeChanger: true,
      pageSizeOptions: ['10', '20', '50', '100', '500'],
    },
    scroll: { x: 'max-content' },
    showIndexColumn: true,
    rowKey: 'id',
    clickToRowSelect: false,
    immediate: false, // 首次加载要等搜索条件填好，见 onMounted
    ...options.table,
  });

  const rowSelection = computed(() =>
    props.selectable
      ? {
          type: 'checkbox' as const,
          onChange: (keys: any[]) => {
            selectedCount.value = keys.length;
          },
        }
      : undefined,
  );

  const clearSelection = () => {
    clearSelectedRowKeys();
    selectedCount.value = 0;
  };

  // 上一次定位时填入的关键字
  let locatedKeyword = '';
  const setKeyword = async (keyword: string) => {
    const empty = Object.fromEntries(options.schemas.map((s) => [s.field, undefined]));
    await getForm().setFieldsValue({ ...empty, keyword: keyword || undefined });
    locatedKeyword = keyword;
  };
  const applyLocate = async () => {
    await setKeyword(props.locateKeyword);
    emit('update:locateKeyword', '');
  };

  onMounted(async () => {
    await nextTick();
    if (props.locateKeyword) await applyLocate();
    reload();
  });

  watch(
    () => [props.nodeId, props.refreshKey, props.locateKeyword],
    async ([nodeId, refreshKey, keyword], [oldNodeId, oldRefreshKey]) => {
      const nodeChanged = nodeId !== oldNodeId;
      if (nodeChanged) clearSelection();
      if (keyword) {
        await applyLocate();
      } else if (nodeChanged) {
        // 定位用的关键字只对当时的节点有意义，换节点后去掉
        if (locatedKeyword && getForm().getFieldsValue().keyword === locatedKeyword) {
          await setKeyword('');
        }
        locatedKeyword = '';
      } else if (refreshKey === oldRefreshKey) {
        return; // 只是父组件清空了关键字
      }
      // 同一节点绑定或解绑后留在当前页
      reload(nodeChanged || keyword ? { page: 1 } : undefined);
    },
  );

  const handleUnbind = () => {
    const rows = getSelectRows();
    if (!rows.length) return;
    const nodeId = props.nodeId;
    createConfirm({
      iconType: 'warning',
      title: `解绑 ${rows.length} ${options.unit}`,
      content: h('div', [
        h('div', '只解除与当前节点的绑定，不会删除资源：'),
        h(
          'ul',
          { class: 'mt-2 pl-5 list-disc', style: 'max-height: 240px; overflow-y: auto' },
          rows.map((row) => h('li', { key: row.id, class: 'break-all' }, options.getName(row))),
        ),
      ]),
      okText: '解绑',
      okButtonProps: { danger: true },
      onOk: async () => {
        await options.unbind({ node_id: nodeId, resource_ids: rows.map((row) => String(row.id)) });
        createMessage.success(`已解绑 ${rows.length} ${options.unit}`);
        clearSelection();
        emit('unbound');
      },
    });
  };

  // 导出当前节点和筛选条件下的全部数据，不只是当前页
  const handleExport = async () => {
    if (exporting.value) return;
    exporting.value = true;
    try {
      const params = { ...lastParams, pageSize: EXPORT_PAGE_SIZE };
      const rows = new Map<number, any>(); // 按 ID 去重，防止翻页期间数据变化造成重复
      for (let page = 1; ; page++) {
        const { items = [], total = 0 } = await fetchResourceByNode({ ...params, page });
        items.forEach((item) => rows.set(item.id, item));
        if (!items.length || page * EXPORT_PAGE_SIZE >= total) break;
      }
      if (!rows.size) {
        createMessage.warning('当前没有可导出的数据');
        return;
      }
      jsonToSheetXlsx({
        data: [...rows.values()].map(options.toExportRow),
        filename: `${options.exportName}_${new Date().getTime()}.xlsx`,
      });
      createMessage.success(`已导出 ${rows.size} 条`);
    } catch (e) {
      console.error('导出失败', e); // 错误提示由请求层统一弹出
    } finally {
      exporting.value = false;
    }
  };

  return { register, rowSelection, selectedCount, handleUnbind, handleExport };
}
