<template>
  <LogDrawer ref="logRef" v-model:open="visible" :title="serviceName" :fileName="`${serviceName}_live`"
    :getSource="getSource" :loading="preparing">
    <template #source>
      <template v-if="runtimeType === 'k8s'">
        <a-select v-if="k8sPodOptions.length" v-model:value="k8sPodName" size="small" class="min-w-60 max-w-full"
          title="Pod" placeholder="选择 Pod" :dropdownMatchSelectWidth="false" :loading="k8sPodLoading"
          :options="k8sPodOptions" show-search @change="connect" />
        <a-input v-else v-model:value="k8sPodName" size="small" class="!w-60" title="Pod" placeholder="Pod 名"
          @pressEnter="connect" />
        <span>{{ k8sCluster || '未识别集群' }} / {{ k8sNamespace }}</span>
      </template>
      <template v-else>
        <a-select v-if="hostOptions.length" v-model:value="selectedHost" size="small" class="min-w-40" title="目标主机"
          :options="hostOptions" @change="connect" />
        <a-input v-else v-model:value="selectedHost" size="small" class="!w-40" title="目标主机" placeholder="目标主机 IP"
          @pressEnter="connect" />
        <span class="truncate max-w-100" :title="target">{{ target }}</span>
      </template>

      <a-popover v-model:open="editing" trigger="click" placement="bottomLeft">
        <template #content>
          <div class="w-80 flex flex-col gap-3 text-xs">
            <template v-if="runtimeType === 'k8s'">
              <label>集群<a-input v-model:value="k8sCluster" size="small" class="mt-1" @pressEnter="applyEdit" /></label>
              <label>命名空间<a-input v-model:value="k8sNamespace" size="small" class="mt-1"
                  @pressEnter="applyEdit" /></label>
            </template>
            <label v-else-if="runtimeType === 'docker'">容器名<a-input v-model:value="customContainerName" size="small"
                class="mt-1" @pressEnter="applyEdit" /></label>
            <label v-else>日志文件路径<a-input v-model:value="customLogPath" size="small" class="mt-1"
                placeholder="/data/logs/app.log" @pressEnter="applyEdit" /></label>
            <a-button size="small" type="primary" class="self-end" @click="applyEdit">连接</a-button>
          </div>
        </template>
        <a>修改</a>
      </a-popover>
    </template>
  </LogDrawer>
</template>

<script lang="ts" setup>
import { computed, nextTick, ref } from 'vue';
import {
  Select as ASelect,
  Input as AInput,
  Button as AButton,
  Popover as APopover,
} from 'ant-design-vue';
import { LogDrawer, type LogDrawerInstance } from '@/components/LogDrawer';
import { getBaselinePods, getJenkinsJobParameters } from '@/api/cicd';

const logRef = ref<LogDrawerInstance>();
const visible = ref(false);
const editing = ref(false);
const preparing = ref(false);
const serviceName = ref('');
const runtimeType = ref<'bin' | 'docker' | 'k8s'>('bin');

// bin & docker 参数
const selectedHost = ref('');
const hostOptions = ref<Array<{ label: string; value: string }>>([]);
const customLogPath = ref('');
const customContainerName = ref('');

// k8s 参数
const k8sCluster = ref('');
const k8sNamespace = ref('default');
const k8sPodName = ref<string>();
const k8sPodOptions = ref<Array<{ label: string; value: string }>>([]);
const k8sPodLoading = ref(false);
const target = computed(() =>
  runtimeType.value === 'docker' ? customContainerName.value : customLogPath.value,
);

// 当前服务，后端按它校验查看权限
let currentJob = { instanceId: '', jobName: '', folder: '' };
// 每次打开加一，准备参数期间关闭或换了服务时，旧的结果不再使用
let openId = 0;

/** 打开实时日志 */
async function open(record: any, instanceId?: number) {
  const id = ++openId;
  const isStale = () => id !== openId || !visible.value;
  currentJob = {
    instanceId: String(instanceId || record?.instanceId || ''),
    jobName: record?.name || record?.jobName || '',
    folder: record?.folder || record?.projectName || '',
  };
  visible.value = true;
  editing.value = false;
  preparing.value = true;
  // 等抽屉打开后才能连接
  await nextTick();

  // 1. 初始化运行时类型
  const rType = String(record?.deployType || 'bin').toLowerCase();
  runtimeType.value = rType === 'k8s' ? 'k8s' : rType === 'docker' ? 'docker' : 'bin';

  // 2. 提取主机列表
  hostOptions.value = [];
  const hosts: string[] = [];
  const extractIps = (val: any) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach((item) => extractIps(item));
    } else if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) {
          parsed.forEach((item) => extractIps(item));
          return;
        }
      } catch {
        // not json
      }
      val.split(/[,;\s]+/).forEach((ip) => {
        const clean = ip.trim();
        if (clean && /^\d{1,3}(\.\d{1,3}){3}$/.test(clean) && !hosts.includes(clean)) {
          hosts.push(clean);
        }
      });
    }
  };

  extractIps(record?.targetHosts);
  extractIps(record?.hostIp);
  extractIps(record?.hosts);
  extractIps(record?.ip);

  // 3. 提取服务纯名称并复用
  const rawJobName = record?.name || record?.jobName || 'app';
  const pureServiceName = rawJobName.includes('/') ? rawJobName.split('/').pop()! : rawJobName;

  serviceName.value = pureServiceName;
  selectedHost.value = '';
  customContainerName.value = record?.containerName || pureServiceName;
  customLogPath.value = record?.logPath || `/data/logs/${pureServiceName}/${pureServiceName}.log`;

  // 4. 初始化 K8s 参数
  k8sCluster.value = record?.targetClusters?.[0] || record?.clusterName || '';
  k8sNamespace.value = record?.namespace || 'default';
  k8sPodName.value = record?.podName || pureServiceName;
  k8sPodOptions.value = [];

  // 5. 若主机列表为空调接口拉取目标主机
  const targetInstId = instanceId || record?.instanceId;
  if (hosts.length === 0 && targetInstId) {
    try {
      const rawName = record?.name || record?.jobName || '';
      const shortJobName = rawName.includes('/') ? rawName.split('/').pop()! : rawName;
      const folder =
        record?.folder ||
        record?.projectName ||
        (rawName.includes('/') ? rawName.split('/')[0] : '');

      const res: any = await getJenkinsJobParameters({
        instanceId: targetInstId,
        jobName: shortJobName,
        folder: folder,
        projectName: folder,
      });
      if (isStale()) return;

      const paramsList = Array.isArray(res) ? res : res?.result || res?.parameters || res?.data || [];
      if (Array.isArray(paramsList)) {
        paramsList.forEach((p: any) => {
          const pName = String(p?.name || '').toLowerCase();
          if (['目标主机', 'target_host', 'targethost', 'hosts', 'host'].some((k) => pName.includes(k))) {
            extractIps(p?.defaultValue);
            if (Array.isArray(p?.choices)) {
              p.choices.forEach((c: any) => extractIps(c));
            }
          }
          if (['容器名', 'container', 'container_name'].some((k) => pName.includes(k)) && p?.defaultValue) {
            if (!record?.containerName) {
              customContainerName.value = String(p.defaultValue).trim();
            }
          }
          const clusterVal = p?.defaultValue || (Array.isArray(p?.choices) ? p.choices[0] : '');
          if (['集群', 'cluster'].some((k) => pName.includes(k)) && clusterVal) {
            if (!record?.clusterName) {
              k8sCluster.value = String(clusterVal).trim();
            }
          }
        });
      }
    } catch (paramErr) {
      console.warn('自动解析服务基线远程目标主机参数失败:', paramErr);
    }
  }

  if (isStale()) return;

  // 6. 选中第一台主机，没有识别到时由用户填写
  hostOptions.value = hosts.map((h) => ({ label: h, value: h }));
  selectedHost.value = hosts[0] || '';

  if (runtimeType.value === 'k8s') await loadK8sPods();
  if (isStale()) return;
  preparing.value = false;
  connect();
}

/**
 * 拉取当前集群/命名空间下匹配服务名的 Pod 列表（支持多副本切换）
 */
async function loadK8sPods() {
  const service = serviceName.value;
  if (!k8sCluster.value || !service) return;
  const id = openId;
  k8sPodLoading.value = true;
  try {
    // 指定的命名空间没有这个服务时，后端会到其他命名空间找
    const { items, exact } = await getBaselinePods({
      ...currentJob,
      clusterName: k8sCluster.value,
      namespace: k8sNamespace.value,
    });
    if (id !== openId) return;
    const pod = items.find((p) => p.status === 'Running') || items[0];
    if (pod?.namespace) k8sNamespace.value = pod.namespace;
    k8sPodOptions.value = items
      .filter((p) => !pod.namespace || p.namespace === pod.namespace)
      .map((p) => ({ label: `${p.name} (${p.status || 'Unknown'})`, value: p.name }));
    // 只有名称相近的 Pod 时让用户自己选，避免打开别的服务的日志
    k8sPodName.value = !pod ? service : exact ? pod.name : undefined;
  } catch (err) {
    console.warn('拉取 K8s Pod 列表失败:', err);
  } finally {
    k8sPodLoading.value = false;
  }
}

const connect = () => logRef.value?.connect();

async function applyEdit() {
  editing.value = false;
  if (runtimeType.value === 'k8s') {
    const id = openId;
    await loadK8sPods();
    if (id !== openId) return;
  }
  connect();
}

function getSource() {
  const type = runtimeType.value;
  const params: Record<string, string> = { ...currentJob, runtimeType: type };
  if (type === 'k8s') {
    if (!k8sCluster.value) return '没有识别到这个服务的集群，请点击上方的“修改”填写';
    if (!k8sPodName.value) return `没有找到与服务 ${serviceName.value} 同名的 Pod，请在上方选择`;
    params.clusterName = k8sCluster.value;
    params.namespace = k8sNamespace.value;
    params.podName = k8sPodName.value;
  } else {
    if (!selectedHost.value) return '没有识别到这个服务的目标主机，请在上方填写主机 IP 后回车';
    params.hostIp = selectedHost.value;
    params.grpcPort = '9091';
    if (type === 'bin') params.logPath = customLogPath.value;
    else params.containerName = customContainerName.value;
  }
  return { path: '/api/cicd/wsBaselineRealtimeLogs', params };
}

defineExpose({ open });
</script>
