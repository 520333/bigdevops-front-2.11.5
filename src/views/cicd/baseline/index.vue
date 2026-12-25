<template>
  <div class="flex items-start lt-lg:flex-col lt-lg:items-stretch cicd-baseline">
    <FolderPanel
      :instanceId="selectedInstanceId"
      :instanceOptions="instanceOptions"
      :folder="folder"
      :folders="folders"
      @instance-change="handleInstanceChange"
      @folder-change="handleFolderChange"
    />
    <BasicTable
      @register="registerTable"
      :row-class-name="getRowClassName"
      @row-click="handleRowClick"
      class="flex-1 min-w-0 cicd-baseline-table"
    >
      <template #tableTitle>
        <div class="flex flex-wrap items-center gap-1">
          <span class="mr-3 text-base font-semibold">服务基线</span>
          <button v-for="item in statusTabs" :key="item.value" type="button" class="status-tab"
            :class="{ 'is-active': item.value === (formFilter.status || '') }"
            :aria-pressed="item.value === (formFilter.status || '')" @click="setFilter({ status: item.value })">
            {{ item.label }} <span :style="{ color: item.color }">{{ item.count }}</span>
          </button>
        </div>
      </template>
      <template #toolbar>
        <Input :value="formFilter.name" class="!w-44" placeholder="搜索服务名或仓库" allow-clear
          @change="(e) => setFilter({ name: e.target.value })" />
        <Select :value="formFilter.deployEnv" class="w-28" placeholder="环境" allow-clear :options="ENV_OPTIONS"
          :dropdown-match-select-width="false" @change="(value: any) => setFilter({ deployEnv: value })" />
        <Select :value="formFilter.lang" class="w-28" placeholder="语言" allow-clear show-search :options="langOptions"
          @change="(value: any) => setFilter({ lang: value })" />
        <a-button :disabled="!selectedInstanceId" :loading="syncLoading" title="从 Jenkins 同步任务"
          v-auth="['POST:/api/cicd/createJenkinsJob', 'POST:/api/cicd/updateJenkinsJob']" @click="handleManualSync">
          同步
        </a-button>
        <a-button type="primary" preIcon="ant-design:plus-outlined" :disabled="!selectedInstanceId"
          v-auth="'POST:/api/cicd/createJenkinsJob'" @click="handleCreateJob">
          新增
        </a-button>
      </template>

      <!-- Custom Body Cells: Action Column -->
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'action'">
          <div @click="highlightRow(record)">
            <TableAction :max-visible="3" :divider="false" :actions="[
              {
                label: '构建',
                tooltip:
                  record.canBuild === false
                    ? '当前环境仅具有只读权限，不可触发构建'
                    : record.status === 'BUILDING'
                      ? '当前任务正在构建中，不可重复发起'
                      : '',
                disabled: record.status === 'BUILDING' || record.canBuild === false,
                auth: 'POST:/api/cicd/triggerJenkinsBuild',
                onClick: () => handleOpenBuildModal(record),
              },
              {
                label: '构建日志',
                auth: 'GET:/api/cicd/getJenkinsBuildLogs',
                onClick: () => handleOpenLogDrawer(record),
              },
              {
                icon: 'ant-design:file-text-outlined',
                label: '实时日志',
                onClick: () => handleOpenRealtimeLogModal(record),
              },
              {
                icon: 'ant-design:edit-outlined',
                label: '编辑',
                auth: 'POST:/api/cicd/updateJenkinsJob',
                onClick: () => handleEditJob(record),
              },
              {
                icon: 'ant-design:delete-outlined',
                color: 'error',
                label: '删除',
                tooltip:
                  record.enableDelete !== 1 ? '已锁定禁止删除 (请在编辑中开启)' : '删除作业',
                disabled: record.enableDelete !== 1 || record.status === 'BUILDING',
                auth: 'DELETE:/api/cicd/deleteJenkinsJob',
                popConfirm: {
                  title: `确认删除服务基线作业 [${record.name}] 吗？`,
                  placement: 'left',
                  confirm: () => handleDeleteJob(record),
                },
              },
            ]" />
          </div>
        </template>
      </template>
    </BasicTable>

    <!-- Create and Edit drawer -->
    <JobDrawer @register="registerCreateDrawer" @success="reload" />

    <!-- Build parameters modal -->
    <BuildModal @register="registerBuildModal" @confirm="handleConfirmBuild" />

    <!-- Real-time log drawer -->
    <JobLogDrawer
      @register="registerLogDrawer"
      @close="refreshSilently"
      @success="refreshSilently"
    />

    <!-- Service baseline live log modal (bin/docker/k8s) -->
    <BaselineRealtimeLogModal ref="realtimeLogModalRef" />
  </div>
</template>

<script lang="ts" setup>
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { Input, Select } from 'ant-design-vue';
import { debounce } from 'lodash-es';
import { BasicTable, useTable, TableAction } from '@/components/Table';
import { useDrawer } from '@/components/Drawer';
import { useModal } from '@/components/Modal';
import { getJenkinsInstanceList, getJenkinsJobList, deleteJenkinsJob } from '@/api/cicd';
import { useMessage } from '@/hooks/web/useMessage';
import { useUserStore } from '@/store/modules/user';
import { BUILD_STATUS } from '@/views/dashboard/analysis/dashboard.data';
import { langOptions } from '../lang.data';
import { ENV_OPTIONS, getColumns } from './job.data';
import FolderPanel from './FolderPanel.vue';
import {
  ALL_FOLDERS,
  FORM_FIELDS,
  ROOT_FOLDER,
  buildFolders,
  getInitialFilter,
  getJobStatus,
  keepTabFilter,
  matchFolder,
  matchForm,
  parseQuery,
  saveFilter,
} from './baselineFilter';
import type { BaselineFilter } from './baselineFilter';
import JobDrawer from './JobDrawer.vue';
import BuildModal from './BuildModal.vue';
import JobLogDrawer from './JobLogDrawer.vue';
import BaselineRealtimeLogModal from './BaselineRealtimeLogModal.vue';

defineOptions({ name: 'JenkinsJobManagement' });

const { createMessage } = useMessage();
const userStore = useUserStore();
const selectedInstanceId = ref<number | undefined>(undefined);
const syncLoading = ref<boolean>(false);
const instanceOptions = ref<any[]>([]);

const route = useRoute();
const { path: pagePath, fullPath: pageFullPath } = route;
const initialFilter = getInitialFilter(route);

// 当前实例的全部服务，目录和其他筛选都在本地完成
const allJobs = ref<any[]>([]);
const folder = ref(initialFilter.folder);
const formFilter = ref<Partial<BaselineFilter>>({});
const folders = computed(() =>
  buildFolders(
    allJobs.value,
    allJobs.value.filter((job) => matchForm(job, formFilter.value)),
  ),
);
// 失败和构建中一直显示，其他状态有服务时才显示
const statusTabs = computed(() => {
  const jobs = allJobs.value.filter(
    (job) =>
      matchFolder(job, folder.value) && matchForm(job, { ...formFilter.value, status: undefined }),
  );
  const tabs = Object.entries(BUILD_STATUS).map(([value, { label, color }]) => ({
    value,
    label,
    color,
    count: jobs.filter((job) => getJobStatus(job) === value).length,
  }));
  return [
    { value: '', label: '全部', color: undefined, count: jobs.length },
    ...tabs.filter(
      ({ value, count }) =>
        count || ['FAILURE', 'BUILDING', formFilter.value.status].includes(value),
    ),
  ];
});
// 已经选定目录、下面也没有子目录时，目录列每行都一样，不用显示
const showFolderColumn = computed(
  () =>
    folder.value === ALL_FOLDERS ||
    folders.value.some((item) => item.value.startsWith(`${folder.value}/`)),
);

// 页面有缓存，切到其他页面后不再改地址，也不再自动刷新
let isActive = true;

function getFilter(): BaselineFilter {
  return { instanceId: selectedInstanceId.value, folder: folder.value, ...formFilter.value };
}

function syncFilter() {
  if (isActive && selectedInstanceId.value) saveFilter(pagePath, getFilter());
}

// 有服务在构建时每 3 秒更新一次
let pollBuildingTimer: any = null;
let requestId = 0;

function checkBuildingPolling(items: any[]) {
  stopBuildingPolling();
  if (isActive && items.some((item) => item.status === 'BUILDING')) {
    pollBuildingTimer = setTimeout(refreshSilently, 3000);
  }
}

function stopBuildingPolling() {
  clearTimeout(pollBuildingTimer);
}

/** 保存最新的服务列表；当前实例里没有原来的目录时，回到全部 */
function setJobs(items: any[]) {
  allJobs.value = items.map((item, idx) => ({
    ...item,
    id: item.id
      ? String(item.id)
      : `${item.projectName || item.folder || 'root'}/${item.name || idx}`,
  }));
  checkBuildingPolling(allJobs.value);
  if (!folders.value.some((item) => item.value === folder.value)) {
    folder.value = ALL_FOLDERS;
    syncFilter();
  }
}

const getRows = () =>
  allJobs.value.filter(
    (job) => matchFolder(job, folder.value) && matchForm(job, formFilter.value),
  );

/** 在后台更新，不显示加载状态，数据没变时表格也不动 */
async function refreshSilently() {
  const instanceId = selectedInstanceId.value;
  if (!instanceId) return;
  const id = ++requestId;
  let items: any[];
  try {
    const res: any = await getJenkinsJobList({ instanceId }, true);
    items = res?.items || res || [];
  } catch {
    if (id === requestId) checkBuildingPolling(allJobs.value);
    return;
  }
  // 等待时又查询过或切换了实例，旧结果不要
  if (id !== requestId) return;
  setJobs(items);
  const rows = getRows();
  if (JSON.stringify(rows) !== JSON.stringify(getDataSource())) {
    setTableData(rows);
    setPagination({ total: rows.length });
  }
}

onBeforeUnmount(() => {
  isActive = false;
  requestId++;
  reloadLater.cancel();
  stopBuildingPolling();
  keepTabFilter(pageFullPath, getFilter());
});

const [registerCreateDrawer, { openDrawer: openCreateDrawer }] = useDrawer();
const [registerBuildModal, { openModal: openBuildModal }] = useModal();
const [registerLogDrawer, { openDrawer: openLogDrawer }] = useDrawer();

const [
  registerTable,
  { reload, getDataSource, setTableData, setPagination },
] = useTable({
  api: async () => {
    const instanceId = selectedInstanceId.value;
    if (!instanceId) return [];
    syncFilter();
    if (!localOnly) {
      const id = ++requestId;
      stopBuildingPolling();
      const res: any = await getJenkinsJobList({ instanceId });
      // 等待时又查询过或切换了实例，旧结果不要
      if (id === requestId) setJobs(res?.items || res || []);
    }
    return getRows();
  },
  immediate: false,
  columns: getColumns(() => showFolderColumn.value),
  useSearchForm: false,
  showTableSetting: true,
  tableSetting: { size: false, fullScreen: false },
  showIndexColumn: false,
  canResize: false,
  rowKey: 'id',
  rowClassName: getRowClassName,
  pagination: {
    pageSize: 20,
    showQuickJumper: true,
  },
  actionColumn: {
    width: 245,
    title: '操作',
    dataIndex: 'action',
    key: 'action',
  },
  tableLayout: 'fixed',
  scroll: { x: 1350 },
});

let localOnly = false;

/** 只换目录或筛选条件时不用重新请求 */
async function reloadLocal() {
  localOnly = true;
  const loading = reload({ page: 1 });
  localOnly = false;
  await loading;
}

function handleFolderChange(value: string) {
  folder.value = value;
  reloadLocal();
}

const reloadLater = debounce(reloadLocal, 200);

function setFilter(filter: Partial<BaselineFilter>) {
  formFilter.value = { ...formFilter.value, ...filter };
  reloadLater();
}

function handleInstanceChange(value: number) {
  selectedInstanceId.value = value;
  allJobs.value = [];
  reload({ page: 1 });
}

async function applyFilter(filter: BaselineFilter) {
  const options = instanceOptions.value;
  if (!options.length) return;
  const isValid = options.some((item) => item.value === filter.instanceId);
  const instanceId = isValid ? filter.instanceId : options[0].value;
  if (instanceId !== selectedInstanceId.value) allJobs.value = [];
  selectedInstanceId.value = instanceId;
  folder.value = filter.folder;
  formFilter.value = Object.fromEntries(FORM_FIELDS.map((key) => [key, filter[key]]));
  await reload({ page: 1 });
}

onMounted(async () => {
  try {
    const res: any = await getJenkinsInstanceList();
    const list = res?.items || res || [];
    instanceOptions.value = list.map((item: any) => ({
      label: `${item.name} (${item.env})`,
      value: item.id,
    }));
    await applyFilter(initialFilter);
  } catch {
    // ignore
  }
});

onActivated(() => {
  if (isActive) return;
  isActive = true;
  // 再次从工作台跳转过来时用新的条件，只是切换标签页则保持原样
  if (window.history.state?.applyQuery) {
    applyFilter(parseQuery(route.query));
    return;
  }
  syncFilter();
  checkBuildingPolling(allJobs.value);
});

onDeactivated(() => {
  isActive = false;
  stopBuildingPolling();
});

const activeRowId = ref<string>('');

function getRowClassName(record: any) {
  const currentKey = record?.id
    ? String(record.id)
    : `${record?.projectName || record?.folder || 'root'}/${record?.name || ''}`;
  return currentKey && currentKey === activeRowId.value
    ? 'active-row-highlight ant-table-row-selected'
    : '';
}

function highlightRow(record: Recordable) {
  if (!record) return;
  const key = record.id
    ? String(record.id)
    : `${record.projectName || record.folder || 'root'}/${record.name || ''}`;
  activeRowId.value = key;
}

function handleRowClick(record: Recordable) {
  highlightRow(record);
}

function handleCreateJob() {
  if (!selectedInstanceId.value) {
    createMessage.warning('请先选择 Jenkins 实例');
    return;
  }
  openCreateDrawer(true, {
    isUpdate: false,
    instanceId: selectedInstanceId.value,
    folder: folder.value === ROOT_FOLDER ? '' : folder.value,
  });
}

function handleEditJob(record: Recordable) {
  highlightRow(record);
  if (!selectedInstanceId.value) return;
  openCreateDrawer(true, {
    isUpdate: true,
    instanceId: selectedInstanceId.value,
    record,
  });
}

function handleOpenBuildModal(record: Recordable) {
  highlightRow(record);
  if (!selectedInstanceId.value) return;
  openBuildModal(true, {
    instanceId: selectedInstanceId.value,
    record,
  });
}

function handleConfirmBuild(data: any) {
  if (!selectedInstanceId.value) return;
  const record = data.record;
  if (record) {
    highlightRow(record);
    record.status = 'BUILDING';
    if (data.branch) {
      record.gitBranch = data.branch;
    }
  }
  checkBuildingPolling([{ status: 'BUILDING' }]);
  const currentUser = userStore.getUserInfo?.username || userStore.getUserInfo?.realName || '';
  openLogDrawer(true, {
    instanceId: selectedInstanceId.value,
    jobName: data.jobName,
    folder: data.folder,
    projectName: data.projectName || data.folder,
    branch: data.branch || '',
    customParams: data.customParams,
    createUserName: currentUser,
    triggerBuild: true,
  });
}

function handleOpenLogDrawer(record: Recordable) {
  highlightRow(record);
  if (!selectedInstanceId.value) return;
  openLogDrawer(true, {
    instanceId: selectedInstanceId.value,
    jobName: record.name,
    folder: record.folder || record.projectName,
    projectName: record.projectName || record.folder,
    buildNumber: record.count || 0,
    triggerBuild: false,
  });
}

const realtimeLogModalRef = ref<any>(null);

function handleOpenRealtimeLogModal(record: Recordable) {
  highlightRow(record);
  realtimeLogModalRef.value?.open(record, selectedInstanceId.value);
}

async function handleDeleteJob(record: Recordable) {
  highlightRow(record);
  if (!selectedInstanceId.value) return;
  try {
    const jobNameKey = record.name || '';
    const shortJobName = jobNameKey.includes('/') ? jobNameKey.split('/').pop()! : jobNameKey;
    const folder =
      record.folder ||
      record.projectName ||
      (jobNameKey.includes('/') ? jobNameKey.split('/')[0] : '');

    await deleteJenkinsJob({
      instanceId: selectedInstanceId.value,
      jobName: shortJobName,
      folder: folder,
      projectName: folder,
    });
    createMessage.success(`作业 [${jobNameKey}] 删除成功！`);
    reload();
  } catch {
    // ignore
  }
}

async function handleManualSync() {
  if (!selectedInstanceId.value) return;
  syncLoading.value = true;
  try {
    await getJenkinsJobList({
      instanceId: selectedInstanceId.value,
      sync: true,
    });
    createMessage.success('远程 Jenkins 状态同步完成！');
    reload();
  } catch {
    createMessage.error('远程同步请求异常');
  } finally {
    syncLoading.value = false;
  }
}
</script>

<style lang="less" scoped>
html:not([data-skin='classic']) .cicd-baseline-table :deep(.ant-table-wrapper) {
  border: 1px solid var(--border-color);
  border-radius: 8px;
}

html:not([data-skin='classic']) .cicd-baseline {
  position: relative;
  min-height: 100%;

  // 目录和列表之间的竖线，和页面一样高
  @media (min-width: 992px) {
    &::before {
      content: '';
      position: absolute;
      top: 16px;
      bottom: 16px;
      left: 232px;
      border-left: 1px solid var(--border-color);
    }
  }
}

.cicd-baseline-table {
  // 公共表格只在带搜索表单时才有外边距，这里没有表单，自己补上
  padding: 16px;

  :deep(.ant-table-wrapper) {
    padding: 12px 16px;
  }

  :deep(.ant-table-thead > tr > th) {
    white-space: nowrap !important;
  }

  // 屏幕窄时标题和筛选换行
  :deep(.ant-table-title .flex) {
    flex-wrap: wrap;
    gap: 8px;
  }
}

.status-tab {
  padding: 2px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: @text-color-secondary;
  font-variant-numeric: tabular-nums;
  cursor: pointer;

  &:hover,
  &:focus-visible {
    background-color: rgb(127 127 127 / 10%);
  }

  &.is-active {
    background-color: rgb(127 127 127 / 16%);
    color: @text-color-base;
    font-weight: 600;
  }
}
</style>
