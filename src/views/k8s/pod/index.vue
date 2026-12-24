<template>
  <div class="p-4">
    <BasicTable @register="registerTable"
      :rowSelection="{ type: 'checkbox', selectedRowKeys: checkedKeys, onChange: onSelectChange }">
      <template #tableTitle>
        <ScopeFilter
          v-model:cluster="selectedCluster"
          v-model:namespace="selectedNamespace"
          v-model:keyword="keyword"
          :clusterOptions="clusterOptions"
          :namespaceOptions="namespaceOptions"
          placeholder="搜索名称、IP 或节点"
          @cluster-change="handleClusterChange"
          @namespace-change="handleNamespaceChange"
          @search="handleReload"
        />
      </template>
      <template #toolbar>
        <div class="flex items-center space-x-3 flex-wrap gap-y-2">
          <Button type="primary" @click="handleCreatePod">
            新增 Pod
          </Button>

          <!-- 🚀 批量删除按钮 -->
          <Popconfirm v-if="checkedKeys.length" title="确定要批量删除选中的 Pod 吗？" ok-text="确认删除" cancel-text="取消"
            @confirm="handleBatchDelete">
            <Button danger>
              批量删除 ({{ checkedKeys.length }})
            </Button>
          </Popconfirm>

          <!-- 🚀 kubectl -w 实时 Watch 状态提示 -->
          <Tag v-if="isWatching" color="success" class="flex items-center px-2 py-1">
            <template #icon>
              <span class="inline-block w-2 h-2 rounded-full bg-green-500 animate-ping mr-1"></span>
            </template>
            实时更新中
          </Tag>
        </div>
      </template>

      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'nodeName'">
          <a v-if="record.nodeName" class="text-blue-500 hover:underline font-medium cursor-pointer"
            @click.stop="handleGoNode(record.nodeName)">
            {{ record.nodeName }} {{ record.hostIP ? `(${record.hostIP})` : '' }}
          </a>
          <span v-else>-</span>
        </template>

        <template v-if="column.key === 'action'">
          <div @click.stop>
            <TableAction :actions="[
              {
                icon: 'ant-design:file-text-outlined',
                label: '日志',
                onClick: handleOpenLogs.bind(null, record),
              },
              {
                icon: 'ant-design:code-outlined',
                label: '终端',
                onClick: handleOpenExec.bind(null, record),
              },
              {
                icon: 'ant-design:edit-outlined',
                label: '编辑',
                onClick: handleEditYaml.bind(null, record),
              },
              {
                icon: 'ant-design:folder-open-outlined',
                label: '文件',
                onClick: handleOpenDownloadFile.bind(null, record),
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
                  title: `确认删除 Pod [${record.name}] 吗？`,
                  confirm: handleDeletePod.bind(null, record),
                },
              },
            ]" />
          </div>
        </template>
      </template>
    </BasicTable>

    <!-- 🚀 新增 / 编辑 Pod YAML 弹窗 -->
    <BasicModal @register="registerYamlModal" :title="isCreate ? '新增 Pod (YAML 声明)' : `编辑 Pod: ${activePodName}`"
      width="60%" @ok="handleSavePod">
      <div class="flex items-center justify-between mb-3">
        <div class="text-xs text-gray-500">
          {{ isCreate ? '请编写完整 Pod YAML 声明，保存后将自动提交至对应 K8s 集群并启动应用。' : '修改 YAML 内容后点击确定，系统将更新应用该 Pod 的声明规则。' }}
        </div>
        <Button size="small" type="default" @click="downloadCurrentYaml">
          下载 YAML
        </Button>
      </div>
      <div class="border rounded bg-gray-900 overflow-hidden">
        <Codemirror v-model="podYamlContent" :style="{ height: '480px' }" :extensions="extensions" />
      </div>
    </BasicModal>

    <!-- 🚀 Pod 实时日志查看弹窗 -->
    <PodLogsModal v-model:open="logsModalVisible" :clusterName="selectedCluster" :namespace="activePodNamespace"
      :podName="activePodName" :containers="activePodContainers" />

    <!-- 🚀 Pod Exec 终端 Shell 弹窗 -->
    <PodExecModal v-model:open="execModalVisible" :clusterName="selectedCluster" :namespace="activePodNamespace"
      :podName="activePodName" :containers="activePodContainers" />

    <!-- 🚀 Pod 容器文件浏览器弹窗 (Kuboard 风格) -->
    <PodFileManagerModal v-model:open="fileDownloadModalVisible" :clusterName="selectedCluster"
      :namespace="activePodNamespace" :podName="activePodName" :containers="activePodContainers" />
  </div>
</template>

<script lang="ts" setup>
import { ref, onUnmounted, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import {
  Button,
  Popconfirm,
  Tag,
} from 'ant-design-vue';
import { BasicTable, useTable, TableAction } from '@/components/Table';
import { BasicModal, useModal } from '@/components/Modal';
import {
  getK8sPodList,
  getK8sPodYaml,
  createK8sPod,
  updateK8sPod,
  deleteK8sPod,
  deleteK8sPodBatch,
} from '@/api/demo/system';
import { columns } from './pod.data';
import { useMessage } from '@/hooks/web/useMessage';
import ScopeFilter from '../components/ScopeFilter.vue';
import { useK8sScope } from '../components/useK8sScope';
import { useGo } from '@/hooks/web/usePage';
import { useGlobSetting } from '@/hooks/setting';
import { getToken } from '@/utils/auth';
import { Codemirror } from 'vue-codemirror';
import { oneDark } from '@codemirror/theme-one-dark';
import { yaml } from '@codemirror/lang-yaml';
import PodLogsModal from './PodLogsModal.vue';
import PodExecModal from './PodExecModal.vue';
import PodFileManagerModal from './PodFileManagerModal.vue';

const route = useRoute();
const globSetting = useGlobSetting();
const { createMessage } = useMessage();
const go = useGo();

const checkedKeys = ref<string[]>([]);
const extensions = [yaml(), oneDark];

function handleGoNode(nodeName: string) {
  go({
    path: '/k8s/node',
    query: { cluster: selectedCluster.value, keyword: nodeName },
  });
}

const {
  selectedCluster,
  selectedNamespace,
  keyword,
  clusterOptions,
  namespaceOptions,
  handleClusterChange,
  handleNamespaceChange,
} = useK8sScope({
  initial: {
    cluster: route.query.cluster as string,
    namespace: route.query.namespace as string,
    keyword: route.query.keyword as string,
  },
  clear: () => {
    checkedKeys.value = [];
    setTableData([]);
  },
  load: () => reload(),
});

const [registerYamlModal, { openModal: openYamlModal, setModalProps: setYamlModalProps, closeModal: closeYamlModal }] = useModal();
const isCreate = ref(false);
const activePodName = ref('');
const activePodNamespace = ref('');
const activePodContainers = ref<string[]>([]);
const podYamlContent = ref('');

const logsModalVisible = ref(false);
const execModalVisible = ref(false);
const fileDownloadModalVisible = ref(false);
const isWatching = ref(false);
let watchWs: WebSocket | null = null;
let watchScope = '';
let left = false;

const defaultPodYaml = `apiVersion: v1
kind: Pod
metadata:
  name: demo-nginx-pod
  namespace: default
  labels:
    app: demo-nginx
spec:
  containers:
  - name: nginx
    image: nginx:latest
    ports:
    - containerPort: 80
`;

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
  const filename = activePodName.value ? `${activePodName.value}.yaml` : 'pod.yaml';
  triggerDownload(filename, podYamlContent.value);
}

async function handleDownloadRowYaml(record: Recordable) {
  try {
    createMessage.loading({ content: `正在读取 Pod [${record.name}] YAML...`, key: 'download_pod_yaml' });
    const yamlStr = await getK8sPodYaml({
      clusterName: selectedCluster.value,
      namespace: record.namespace,
      name: record.name,
    });
    createMessage.destroy('download_pod_yaml');
    const content = typeof yamlStr === 'string' ? yamlStr : JSON.stringify(yamlStr, null, 2);
    triggerDownload(`${record.name}.yaml`, content);
    createMessage.success(`Pod [${record.name}.yaml] 下载成功`);
  } catch (e: any) {
    console.error(e);
    createMessage.error({ content: '获取 YAML 失败: ' + (e.message || e), key: 'download_pod_yaml' });
  }
}

const [registerTable, { reload, getDataSource, setTableData }] = useTable({
  api: async function load() {
    const clusterName = selectedCluster.value;
    const namespace = selectedNamespace.value;
    // 等待期间切换过集群或命名空间时，改为加载新的，避免显示旧集群的数据
    const isStale = () =>
      clusterName !== selectedCluster.value || namespace !== selectedNamespace.value;
    if (!clusterName) {
      return { items: [], total: 0 };
    }
    try {
      const res = await getK8sPodList({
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
      // 连接断开或换了集群、命名空间时重新监听
      initPodWatch();
      return {
        items: list,
        total: res?.total || 0,
      };
    } catch (e: any) {
      if (isStale()) return load();
      // Axios 响应拦截器已统一进行异常提示，此处捕获异常并返回空数据兜底
      return { items: [], total: 0 };
    }
  },
  pagination: {
    showQuickJumper: false,
  },
  immediate: false,
  columns,
  bordered: true,
  showIndexColumn: false,
  useSearchForm: false,
  showTableSetting: true,
  clickToRowSelect: true,
  actionColumn: {
    width: 170,
    title: '操作',
    dataIndex: 'action',
    key: 'action',
    fixed: 'right',
  },
});

function onSelectChange(keys: any[]) {
  checkedKeys.value = keys;
}

// 3. 类似于 kubectl get pod -w 的 WebSocket 实时 Watch 功能
function stopPodWatch() {
  if (watchWs) {
    watchWs.onopen = null;
    watchWs.onmessage = null;
    watchWs.onerror = null;
    watchWs.onclose = null;
    if (watchWs.readyState === WebSocket.OPEN) {
      watchWs.close();
    } else if (watchWs.readyState === WebSocket.CONNECTING) {
      const ws = watchWs;
      ws.onopen = () => ws.close();
    }
    watchWs = null;
  }
  isWatching.value = false;
}

function initPodWatch() {
  const scope = `${selectedCluster.value}/${selectedNamespace.value}`;
  if (left || (watchWs && watchWs.readyState <= WebSocket.OPEN && scope === watchScope)) return;
  stopPodWatch();
  if (!selectedCluster.value) return;
  watchScope = scope;

  const apiUrl = globSetting.apiUrl || '';
  let wsHost = '';
  if (apiUrl.startsWith('http://') || apiUrl.startsWith('https://')) {
    wsHost = apiUrl.replace(/^http/, 'ws');
  } else {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    wsHost = `${protocol}//${window.location.host}${apiUrl.startsWith('/') ? '' : '/'}${apiUrl}`;
  }

  const token = getToken() || '';
  const path = wsHost.endsWith('/') ? wsHost.slice(0, -1) : wsHost;
  const wsUrl = `${path}/api/k8s/wsK8sPodWatch?clusterName=${encodeURIComponent(
    selectedCluster.value,
  )}&namespace=${encodeURIComponent(selectedNamespace.value)}&token=${encodeURIComponent(token)}`;

  watchWs = new WebSocket(wsUrl);

  watchWs.onopen = () => {
    isWatching.value = true;
  };

  watchWs.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      const eventType = msg.type; // "ADDED" | "MODIFIED" | "DELETED"
      const pod = msg.pod;
      if (!pod || !pod.name) return;

      const currentData = getDataSource();
      const targetRow = currentData.find((item: any) => item.name === pod.name && item.namespace === pod.namespace);

      if (eventType === 'MODIFIED' || eventType === 'ADDED') {
        if (targetRow) {
          Object.assign(targetRow, pod, { key: `${pod.namespace}/${pod.name}` });
        } else {
          if (!selectedNamespace.value || selectedNamespace.value === pod.namespace) {
            if (keyword.value.trim()) {
              const kw = keyword.value.trim().toLowerCase();
              const matched =
                pod.name.toLowerCase().includes(kw) ||
                (pod.podIP && pod.podIP.includes(kw)) ||
                (pod.nodeName && pod.nodeName.toLowerCase().includes(kw));
              if (!matched) return;
            }
            currentData.unshift({
              ...pod,
              key: `${pod.namespace}/${pod.name}`,
            });
            setTableData([...currentData]);
          }
        }
      } else if (eventType === 'DELETED') {
        const idx = currentData.findIndex((item: any) => item.name === pod.name && item.namespace === pod.namespace);
        if (idx !== -1) {
          currentData.splice(idx, 1);
          setTableData([...currentData]);
        }
      }
    } catch (e) {
      console.error('Pod Watch 消息解析异常:', e);
    }
  };

  watchWs.onclose = () => {
    isWatching.value = false;
  };

  watchWs.onerror = () => {
    isWatching.value = false;
  };
}

async function handleReload() {
  checkedKeys.value = [];
  await reload();
}

function handleCreatePod() {
  isCreate.value = true;
  activePodName.value = '';
  podYamlContent.value = defaultPodYaml;
  openYamlModal(true);
}

function handleOpenLogs(record: Recordable) {
  activePodName.value = record.name;
  activePodNamespace.value = record.namespace;
  activePodContainers.value = record.containers || [];
  logsModalVisible.value = true;
}

function handleOpenExec(record: Recordable) {
  activePodName.value = record.name;
  activePodNamespace.value = record.namespace;
  activePodContainers.value = record.containers || [];
  execModalVisible.value = true;
}

function handleOpenDownloadFile(record: Recordable) {
  activePodName.value = record.name;
  activePodNamespace.value = record.namespace;
  activePodContainers.value = record.containers || [];
  fileDownloadModalVisible.value = true;
}

async function handleEditYaml(record: Recordable) {
  try {
    createMessage.loading({ content: `正在读取 Pod [${record.name}] YAML...`, key: 'load_pod_yaml' });
    const yamlStr = await getK8sPodYaml({
      clusterName: selectedCluster.value,
      namespace: record.namespace,
      name: record.name,
    });
    createMessage.destroy('load_pod_yaml');
    isCreate.value = false;
    activePodName.value = record.name;
    activePodNamespace.value = record.namespace;
    podYamlContent.value = typeof yamlStr === 'string' ? yamlStr : JSON.stringify(yamlStr, null, 2);
    openYamlModal(true);
  } catch (e: any) {
    console.error(e);
    createMessage.error({ content: '获取 Pod YAML 失败: ' + (e.message || e), key: 'load_pod_yaml' });
  }
}

async function handleSavePod() {
  if (!podYamlContent.value.trim()) {
    createMessage.warning('Pod YAML 内容不能为空');
    return;
  }
  try {
    if (isCreate.value) {
      setYamlModalProps({ confirmLoading: true });
      await createK8sPod({
        clusterName: selectedCluster.value,
        namespace: selectedNamespace.value,
        yamlContent: podYamlContent.value,
      });
      createMessage.success('Pod 创建成功');
    } else {
      setYamlModalProps({ confirmLoading: true });
      await updateK8sPod({
        clusterName: selectedCluster.value,
        namespace: activePodNamespace.value,
        yamlContent: podYamlContent.value,
      });
      createMessage.success('Pod 更新成功');
    }
    closeYamlModal();
    await reload();
  } catch (e: any) {
    console.error(e);
    createMessage.error('保存失败: ' + (e.message || e));
  } finally {
    setYamlModalProps({ confirmLoading: false });
  }
}

async function handleDeletePod(record: Recordable) {
  try {
    createMessage.loading({ content: `正在删除 Pod [${record.name}]...`, key: 'del_pod' });
    await deleteK8sPod({
      clusterName: selectedCluster.value,
      namespace: record.namespace,
      name: record.name,
    });
    createMessage.success({ content: `Pod [${record.name}] 删除提交成功`, key: 'del_pod' });
    await reload();
  } catch (e: any) {
    console.error(e);
    createMessage.error({ content: '删除失败: ' + (e.message || e), key: 'del_pod' });
  }
}

async function handleBatchDelete() {
  if (checkedKeys.value.length === 0) return;
  try {
    const allRows = getDataSource();
    const items = checkedKeys.value
      .map((key) => {
        const row = allRows.find((item: any) => `${item.namespace}/${item.name}` === key);
        if (row) {
          return { namespace: row.namespace, name: row.name };
        }
        const parts = key.split('/');
        if (parts.length >= 2) {
          return { namespace: parts[0], name: parts.slice(1).join('/') };
        }
        return { namespace: selectedNamespace.value, name: key };
      })
      .filter((item) => item.name);

    createMessage.loading({ content: `正在批量删除 ${items.length} 个 Pod...`, key: 'batch_del_pod' });
    await deleteK8sPodBatch({
      clusterName: selectedCluster.value,
      items,
    });
    createMessage.success({ content: '批量删除操作完成', key: 'batch_del_pod' });
    checkedKeys.value = [];
    await reload();
  } catch (e: any) {
    console.error(e);
    createMessage.error({ content: '批量删除失败: ' + (e.message || e), key: 'batch_del_pod' });
  }
}

onUnmounted(() => {
  left = true;
  stopPodWatch();
});
</script>
