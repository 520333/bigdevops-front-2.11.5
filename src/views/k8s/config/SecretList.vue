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
          placeholder="搜索 Secret 名称"
          @cluster-change="handleClusterChange"
          @namespace-change="handleNamespaceChange"
          @search="handleReload"
        />
      </template>
      <template #toolbar>
        <div class="flex items-center space-x-3 flex-wrap gap-y-2">
          <a-button type="primary" @click="handleCreateSec">
            新增 Secret
          </a-button>

          <a-popconfirm
            v-if="checkedKeys.length"
            title="确定要批量删除选中的 Secret 吗？"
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
                    title: `确认删除 Secret [${record.name}] 吗？`,
                    confirm: handleDeleteSec.bind(null, record),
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
      :title="isCreate ? '新增 Secret (YAML 声明)' : `编辑 Secret: ${activeName}`"
      width="65%"
      :confirmLoading="modalLoading"
      @ok="handleSaveSec"
    >
      <div class="flex items-center justify-between mb-3">
        <div class="text-xs text-gray-500">
          {{ isCreate ? '请编写完整 Secret YAML 声明，保存后将创建加密凭据。' : '修改 YAML 内容后点击确定，系统将在线更新该 Secret。' }}
        </div>
        <a-button size="small" type="default" @click="downloadCurrentYaml">
          下载 YAML
        </a-button>
      </div>
      <div class="border rounded bg-gray-900 overflow-hidden">
        <Codemirror
          v-model="secYamlContent"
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
  } from 'ant-design-vue';
  import { BasicTable, useTable, TableAction, BasicColumn } from '@/components/Table';
  import {
    getK8sSecretList,
    getK8sSecretYaml,
    createK8sSecret,
    updateK8sSecret,
    deleteK8sSecret,
    deleteK8sSecretBatch,
  } from '@/api/demo/system';
  import { useMessage } from '@/hooks/web/useMessage';
  import ScopeFilter from '../components/ScopeFilter.vue';
  import { useK8sScope } from '../components/useK8sScope';
  import { Codemirror } from 'vue-codemirror';
  import { oneDark } from '@codemirror/theme-one-dark';
  import { yaml } from '@codemirror/lang-yaml';

  const { createMessage } = useMessage();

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
  const secYamlContent = ref('');

  const defaultSecYaml = `apiVersion: v1
kind: Secret
metadata:
  name: demo-secret
  namespace: default
type: Opaque
stringData:
  DB_PASSWORD: "supersecretpass"
`;

  const columns: BasicColumn[] = [
    { title: 'Secret 名称', dataIndex: 'name', width: 240, ellipsis: true },
    {
      title: '命名空间',
      dataIndex: 'namespace',
      width: 140,
      customRender: ({ record }) => h(Tag, { color: 'blue' }, () => record.namespace || '-'),
    },
    {
      title: '凭据类型 (Type)',
      dataIndex: 'type',
      width: 200,
      customRender: ({ record }) => h(Tag, { color: 'purple' }, () => record.type || 'Opaque'),
    },
    {
      title: '键值项数量',
      dataIndex: 'dataCount',
      width: 140,
      customRender: ({ record }) => `${record.dataCount || 0} 项凭据`,
    },
    { title: '存活时间', dataIndex: 'age', width: 120, customRender: ({ record }) => record.age || '-' },
    { title: '创建时间', dataIndex: 'createdAt', width: 180, customRender: ({ record }) => record.createdAt || '-' },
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
        const res = await getK8sSecretList({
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
    const filename = activeName.value ? `${activeName.value}.yaml` : 'secret.yaml';
    triggerDownload(filename, secYamlContent.value);
  }

  async function handleDownloadRowYaml(record: Recordable) {
    try {
      createMessage.loading({ content: `正在读取 Secret [${record.name}] YAML...`, key: 'download_sec_yaml' });
      const yamlStr = await getK8sSecretYaml({ clusterName: selectedCluster.value, namespace: record.namespace, name: record.name });
      createMessage.destroy('download_sec_yaml');
      const content = typeof yamlStr === 'string' ? yamlStr : JSON.stringify(yamlStr, null, 2);
      triggerDownload(`${record.name}.yaml`, content);
      createMessage.success(`Secret [${record.name}.yaml] 下载成功`);
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '获取 YAML 失败: ' + (e.message || e), key: 'download_sec_yaml' });
    }
  }

  async function handleReload() {
    checkedKeys.value = [];
    await reload();
  }

  function handleCreateSec() {
    isCreate.value = true;
    activeName.value = '';
    secYamlContent.value = defaultSecYaml;
    modalVisible.value = true;
  }

  async function handleEditYaml(record: Recordable) {
    try {
      createMessage.loading({ content: `正在读取 Secret [${record.name}] YAML...`, key: 'load_sec_yaml' });
      const yamlStr = await getK8sSecretYaml({ clusterName: selectedCluster.value, namespace: record.namespace, name: record.name });
      createMessage.destroy('load_sec_yaml');
      isCreate.value = false;
      activeName.value = record.name;
      activeNamespace.value = record.namespace;
      secYamlContent.value = typeof yamlStr === 'string' ? yamlStr : JSON.stringify(yamlStr, null, 2);
      modalVisible.value = true;
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '获取 YAML 失败: ' + (e.message || e), key: 'load_sec_yaml' });
    }
  }

  async function handleSaveSec() {
    if (!secYamlContent.value.trim()) return createMessage.warning('YAML 内容不能为空');
    modalLoading.value = true;
    try {
      if (isCreate.value) {
        await createK8sSecret({ clusterName: selectedCluster.value, namespace: selectedNamespace.value, yamlContent: secYamlContent.value });
        createMessage.success('Secret 创建成功');
      } else {
        await updateK8sSecret({ clusterName: selectedCluster.value, namespace: activeNamespace.value, yamlContent: secYamlContent.value });
        createMessage.success('Secret 更新成功');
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

  async function handleDeleteSec(record: Recordable) {
    try {
      createMessage.loading({ content: `正在删除 Secret [${record.name}]...`, key: 'del_sec' });
      await deleteK8sSecret({ clusterName: selectedCluster.value, namespace: record.namespace, name: record.name });
      createMessage.success({ content: `Secret [${record.name}] 删除成功`, key: 'del_sec' });
      await reload();
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '删除失败: ' + (e.message || e), key: 'del_sec' });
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

      createMessage.loading({ content: `正在批量删除 ${items.length} 个 Secret...`, key: 'batch_del_sec' });
      await deleteK8sSecretBatch({ clusterName: selectedCluster.value, items });
      createMessage.success({ content: '批量删除操作完成', key: 'batch_del_sec' });
      checkedKeys.value = [];
      await reload();
    } catch (e: any) {
      console.error(e);
      createMessage.error({ content: '批量删除失败: ' + (e.message || e), key: 'batch_del_sec' });
    }
  }
</script>
