<template>
  <div>
    <BasicTable
      @register="registerTable"
      :rowSelection="{ type: 'checkbox', selectedRowKeys: checkedKeys, onChange: onSelectChange }"
    >
      <template #tableTitle>
        <ScopeFilter
          v-model:cluster="selectedCluster"
          v-model:namespace="selectedNamespace"
          v-model:keyword="keyword"
          :clusterOptions="clusterOptions"
          :namespaceOptions="namespaceOptions"
          placeholder="搜索名称或镜像"
          @cluster-change="handleClusterChange"
          @namespace-change="handleNamespaceChange"
          @search="handleReload"
        />
      </template>
      <template #toolbar>
        <div class="flex items-center space-x-3 flex-wrap gap-y-2">
          <a-button type="primary" @click="handleCreateDs">
            新增 DaemonSet
          </a-button>

          <a-popconfirm
            v-if="checkedKeys.length"
            title="确定要批量删除选中的 DaemonSet 吗？"
            ok-text="确认删除"
            cancel-text="取消"
            @confirm="handleBatchDelete"
          >
            <a-button danger>
              批量删除 ({{ checkedKeys.length }})
            </a-button>
          </a-popconfirm>

        </div>
      </template>

      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'action'">
          <div @click.stop>
            <TableAction
              :actions="[
                {
                  icon: 'ant-design:appstore-outlined',
                  label: 'Pod',
                  onClick: handleGoPods.bind(null, record),
                },
                {
                  icon: 'ant-design:redo-outlined',
                  label: '重启',
                  popConfirm: {
                    title: `确认重启 DaemonSet [${record.name}] 吗？`,
                    confirm: handleRolloutRestart.bind(null, record),
                  },
                },
                {
                  icon: 'ant-design:edit-outlined',
                  label: '编辑',
                  onClick: handleEditYaml.bind(null, record),
                },
                {
                  icon: 'ant-design:download-outlined',
                  label: '下载 YAML',
                  onClick: handleDownloadRowYaml.bind(null, record),
                },
                {
                  icon: 'ant-design:delete-outlined',
                  color: 'error',
                  label: '删除',
                  popConfirm: {
                    title: `确认删除 DaemonSet [${record.name}] 吗？`,
                    confirm: handleDeleteDs.bind(null, record),
                  },
                },
              ]"
            />
          </div>
        </template>
      </template>
    </BasicTable>

    <!-- YAML 弹窗 -->
    <a-modal
      v-model:open="modalVisible"
      :title="isCreate ? '新增 DaemonSet (YAML 声明)' : `编辑 DaemonSet: ${activeName}`"
      width="65%"
      :confirmLoading="modalLoading"
      @ok="handleSaveDs"
    >
      <div class="flex items-center justify-between mb-3">
        <div class="text-xs text-gray-500">
          {{ isCreate ? '请编写完整 DaemonSet YAML 声明，保存后将在集群符合条件的各个 Node 节点部署 Pod。' : '修改 YAML 内容后点击确定，系统将更新该 DaemonSet 配置。' }}
        </div>
        <a-button size="small" type="default" @click="downloadCurrentYaml">
          下载 YAML
        </a-button>
      </div>
      <div class="border rounded bg-gray-900 overflow-hidden">
        <Codemirror
          v-model="dsYamlContent"
          :style="{ height: '500px' }"
          :extensions="extensions"
        />
      </div>
    </a-modal>
  </div>
</template>

<script lang="ts" setup>
  import { ref, h } from 'vue';
  import {
    Button as AButton,
    Modal as AModal,
    Popconfirm as APopconfirm,
    Tag,
    Tooltip,
  } from 'ant-design-vue';
  import { BasicTable, useTable, TableAction, BasicColumn } from '@/components/Table';
  import {
    getK8sDaemonSetList,
    getK8sDaemonSetYaml,
    createK8sDaemonSet,
    updateK8sDaemonSet,
    restartK8sDaemonSet,
    deleteK8sDaemonSet,
    deleteK8sDaemonSetBatch,
  } from '@/api/demo/system';
  import { useMessage } from '@/hooks/web/useMessage';
  import ScopeFilter from '../components/ScopeFilter.vue';
  import { useK8sScope } from '../components/useK8sScope';
  import { useGo } from '@/hooks/web/usePage';
  import { Codemirror } from 'vue-codemirror';
  import { oneDark } from '@codemirror/theme-one-dark';
  import { yaml } from '@codemirror/lang-yaml';

  const { createMessage } = useMessage();
  const go = useGo();

  const checkedKeys = ref<string[]>([]);
  const extensions = [yaml(), oneDark];

  const {
    selectedCluster,
    selectedNamespace,
    keyword,
    clusterOptions,
    namespaceOptions,
    handleClusterChange,
    handleNamespaceChange,
  } = useK8sScope({
    clear: () => {
      checkedKeys.value = [];
      setTableData([]);
    },
    load: () => reload(),
  });

  const modalVisible = ref(false);
  const modalLoading = ref(false);
  const isCreate = ref(false);
  const activeName = ref('');
  const activeNamespace = ref('');
  const dsYamlContent = ref('');

  const defaultDsYaml = `apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: demo-fluentd-ds
  namespace: kube-system
spec:
  selector:
    matchLabels:
      name: fluentd
  template:
    metadata:
      labels:
        name: fluentd
    spec:
      containers:
      - name: fluentd
        image: fluent/fluentd-kubernetes-daemonset:v1-debian-elasticsearch
`;

  const columns: BasicColumn[] = [
    { title: 'DaemonSet 名称', dataIndex: 'name', width: 220, ellipsis: true },
    {
      title: '命名空间',
      dataIndex: 'namespace',
      width: 130,
      customRender: ({ record }) => h(Tag, { color: 'blue' }, () => record.namespace || '-'),
    },
    {
      title: '就绪 / 期望 Node 副本',
      dataIndex: 'ready',
      width: 170,
      customRender: ({ record }) => {
        const isReady = record.numberReady === record.desiredNumberScheduled && record.desiredNumberScheduled > 0;
        const color = isReady ? 'green' : record.desiredNumberScheduled === 0 ? 'default' : 'orange';
        return h(Tag, { color }, () => record.ready || '0/0');
      },
    },
    {
      title: '当前 / 可用节点数',
      dataIndex: 'nodeCounts',
      width: 160,
      customRender: ({ record }) => `当前: ${record.currentNumberScheduled || 0} | 可用: ${record.numberAvailable || 0}`,
    },
    {
      title: '容器镜像',
      dataIndex: 'images',
      width: 240,
      ellipsis: true,
      customRender: ({ record }) => {
        const images: string[] = record.images || [];
        if (images.length === 0) return '-';
        const tooltipVNode = h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
          images.map((img, idx) => h('div', { key: idx, style: { whiteSpace: 'nowrap' } }, img)),
        );
        return h(
          Tooltip,
          { overlayStyle: { maxWidth: 'none' }, overlayInnerStyle: { whiteSpace: 'nowrap' } },
          { title: () => tooltipVNode, default: () => h('span', { class: 'cursor-pointer hover:text-blue-500' }, images.join(', ')) },
        );
      },
    },
    { title: '存活时间', dataIndex: 'age', width: 110, customRender: ({ record }) => record.age || '-' },
    { title: '创建时间', dataIndex: 'createdAt', width: 160, customRender: ({ record }) => record.createdAt || '-' },
  ];

  const [registerTable, { reload, getDataSource, setTableData }] = useTable({
    api: async function load() {
      const clusterName = selectedCluster.value;
      const namespace = selectedNamespace.value;
      // 等待期间切换过集群或命名空间时，改为加载新的，避免显示旧集群的数据
      const isStale = () =>
        clusterName !== selectedCluster.value || namespace !== selectedNamespace.value;
      if (!clusterName) return { items: [], total: 0 };
      try {
        const res = await getK8sDaemonSetList({
          clusterName,
          namespace,
          keyword: keyword.value,
        });
        if (isStale()) return load();
        const list = (res?.items || []).map((item: any) => ({
          ...item,
          key: `${item.namespace}/${item.name}`,
        }));
        checkedKeys.value = checkedKeys.value.filter((key) =>
          list.some((item: any) => item.key === key),
        );
        return { items: list, total: res?.total || 0 };
      } catch (e: any) {
        // Axios 响应拦截器已统一进行异常提示，此处捕获异常并返回空数据兜底
        if (isStale()) return load();
        return { items: [], total: 0 };
      }
    },
    columns,
    pagination: {
      showQuickJumper: false,
    },
    immediate: false,
    bordered: true,
    showIndexColumn: false,
    useSearchForm: false,
    showTableSetting: true,
    clickToRowSelect: true,
    actionColumn: { width: 170, title: '操作', dataIndex: 'action', key: 'action', fixed: 'right' },
  });

  function onSelectChange(keys: any[]) { checkedKeys.value = keys; }

  function handleGoPods(record: Recordable) {
    go({ path: '/k8s/pod', query: { cluster: selectedCluster.value, namespace: record.namespace, keyword: record.name } });
  }

  function triggerDownload(filename: string, content: string) {
    if (!content) return;
    const blob = new Blob([content], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.yaml') ? filename : `${filename}.yaml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadCurrentYaml() {
    const filename = activeName.value ? `${activeName.value}.yaml` : 'daemonset.yaml';
    triggerDownload(filename, dsYamlContent.value);
  }

  async function handleDownloadRowYaml(record: Recordable) {
    try {
      createMessage.loading({ content: `正在读取 DaemonSet [${record.name}] YAML...`, key: 'download_ds_yaml' });
      const yamlStr = await getK8sDaemonSetYaml({ clusterName: selectedCluster.value, namespace: record.namespace, name: record.name });
      createMessage.destroy('download_ds_yaml');
      const content = typeof yamlStr === 'string' ? yamlStr : JSON.stringify(yamlStr, null, 2);
      triggerDownload(`${record.name}.yaml`, content);
      createMessage.success(`DaemonSet [${record.name}.yaml] 下载成功`);
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '获取 YAML 失败: ' + (e.message || e), key: 'download_ds_yaml' });
    }
  }

  async function handleReload() {
    checkedKeys.value = [];
    await reload();
  }

  function handleCreateDs() {
    isCreate.value = true;
    activeName.value = '';
    dsYamlContent.value = defaultDsYaml;
    modalVisible.value = true;
  }

  async function handleRolloutRestart(record: Recordable) {
    try {
      createMessage.loading({ content: `正在重启 DaemonSet [${record.name}]...`, key: 'restart_ds' });
      await restartK8sDaemonSet({ clusterName: selectedCluster.value, namespace: record.namespace, name: record.name });
      createMessage.success({ content: `DaemonSet [${record.name}] 重启成功`, key: 'restart_ds' });
      await reload();
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '重启失败: ' + (e.message || e), key: 'restart_ds' });
    }
  }

  async function handleEditYaml(record: Recordable) {
    try {
      createMessage.loading({ content: `正在读取 DaemonSet [${record.name}] YAML...`, key: 'load_ds_yaml' });
      const yamlStr = await getK8sDaemonSetYaml({ clusterName: selectedCluster.value, namespace: record.namespace, name: record.name });
      createMessage.destroy('load_ds_yaml');
      isCreate.value = false;
      activeName.value = record.name;
      activeNamespace.value = record.namespace;
      dsYamlContent.value = typeof yamlStr === 'string' ? yamlStr : JSON.stringify(yamlStr, null, 2);
      modalVisible.value = true;
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '获取 YAML 失败: ' + (e.message || e), key: 'load_ds_yaml' });
    }
  }

  async function handleSaveDs() {
    if (!dsYamlContent.value.trim()) return createMessage.warning('YAML 内容不能为空');
    modalLoading.value = true;
    try {
      if (isCreate.value) {
        await createK8sDaemonSet({ clusterName: selectedCluster.value, namespace: selectedNamespace.value, yamlContent: dsYamlContent.value });
        createMessage.success('DaemonSet 创建成功');
      } else {
        await updateK8sDaemonSet({ clusterName: selectedCluster.value, namespace: activeNamespace.value, yamlContent: dsYamlContent.value });
        createMessage.success('DaemonSet 更新成功');
      }
      modalVisible.value = false;
      await reload();
    } catch (e: any) {
      console.error(e);
      createMessage.error('保存失败: ' + (e.message || e));
    } finally {
      modalLoading.value = false;
    }
  }

  async function handleDeleteDs(record: Recordable) {
    try {
      createMessage.loading({ content: `正在删除 DaemonSet [${record.name}]...`, key: 'del_ds' });
      await deleteK8sDaemonSet({ clusterName: selectedCluster.value, namespace: record.namespace, name: record.name });
      createMessage.success({ content: `DaemonSet [${record.name}] 删除成功`, key: 'del_ds' });
      await reload();
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '删除失败: ' + (e.message || e), key: 'del_ds' });
    }
  }

  async function handleBatchDelete() {
    if (checkedKeys.value.length === 0) return;
    try {
      const allRows = getDataSource();
      const items = checkedKeys.value
        .map((key) => {
          const row = allRows.find((item: any) => `${item.namespace}/${item.name}` === key);
          if (row) return { namespace: row.namespace, name: row.name };
          const parts = key.split('/');
          if (parts.length >= 2) return { namespace: parts[0], name: parts.slice(1).join('/') };
          return { namespace: selectedNamespace.value, name: key };
        })
        .filter((item) => item.name);

      createMessage.loading({ content: `正在批量删除 ${items.length} 个 DaemonSet...`, key: 'batch_del_ds' });
      await deleteK8sDaemonSetBatch({ clusterName: selectedCluster.value, items });
      createMessage.success({ content: '批量删除操作完成', key: 'batch_del_ds' });
      checkedKeys.value = [];
      await reload();
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '批量删除失败: ' + (e.message || e), key: 'batch_del_ds' });
    }
  }
</script>
