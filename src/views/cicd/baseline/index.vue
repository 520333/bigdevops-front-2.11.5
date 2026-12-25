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
      <template #form-advanceBefore>
        <a-button type="link" size="small" @click="showMore = !showMore">
          {{ showMore ? '收起' : moreCount ? `更多 (${moreCount})` : '更多' }}
        </a-button>
      </template>
      <template #toolbar>
        <a-button type="primary" preIcon="ant-design:plus-outlined" :disabled="!selectedInstanceId"
          v-auth="'POST:/api/cicd/createJenkinsJob'" @click="handleCreateJob">
          新增服务基线
        </a-button>
        <a-button :disabled="!selectedInstanceId" :loading="syncLoading" preIcon="ant-design:sync-outlined"
          v-auth="['POST:/api/cicd/createJenkinsJob', 'POST:/api/cicd/updateJenkinsJob']" @click="handleManualSync">
          同步远程任务
        </a-button>
      </template>

      <!-- Custom Body Cells: Action Column -->
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'action'">
          <div @click="highlightRow(record)">
            <TableAction :actions="[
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
import { BasicTable, useTable, TableAction } from '@/components/Table';
import { useDrawer } from '@/components/Drawer';
import { useModal } from '@/components/Modal';
import { getJenkinsInstanceList, getJenkinsJobList, deleteJenkinsJob } from '@/api/cicd';
import { useMessage } from '@/hooks/web/useMessage';
import { useUserStore } from '@/store/modules/user';
import { getColumns, getSearchFormSchema } from './job.data';
import FolderPanel from './FolderPanel.vue';
import {
  ALL_FOLDERS,
  FORM_FIELDS,
  ROOT_FOLDER,
  buildFolders,
  getInitialFilter,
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
const moreCount = computed(
  () => [formFilter.value.gitRepo, formFilter.value.lang].filter(Boolean).length,
);
const showMore = ref(!!(initialFilter.gitRepo || initialFilter.lang));
// 已经选定目录、下面也没有子目录时，目录列每行都一样，不用显示
const showFolderColumn = computed(
  () =>
    folder.value === ALL_FOLDERS ||
    folders.value.some((item) => item.value.startsWith(`${folder.value}/`)),
);

// 页面有缓存，切到其他页面后不再改地址，也不再自动刷新
let isActive = true;
let isFilling = false;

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
  stopBuildingPolling();
  keepTabFilter(pageFullPath, getFilter());
});

const [registerCreateDrawer, { openDrawer: openCreateDrawer }] = useDrawer();
const [registerBuildModal, { openModal: openBuildModal }] = useModal();
const [registerLogDrawer, { openDrawer: openLogDrawer }] = useDrawer();

const [
  registerTable,
  { reload, getForm, setSelectedRowKeys, getDataSource, setTableData, setPagination },
] = useTable({
  title: '服务基线列表',
  api: async (params) => {
    const instanceId = selectedInstanceId.value;
    if (!instanceId) return [];
    formFilter.value = Object.fromEntries(
      FORM_FIELDS.map((key) => [key, params?.[key] || undefined]),
    );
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
  formConfig: {
    labelWidth: 80,
    schemas: getSearchFormSchema(
      () => showMore.value,
      // 代码回填条件时也会触发下拉的 onChange，由 applyFilter 统一查询
      () => !isFilling && getForm().submit(),
    ),
    showAdvancedButton: false,
    actionColOptions: { span: undefined, flex: 'auto' },
    autoSubmitOnEnter: true,
  },
  useSearchForm: true,
  showTableSetting: true,
  bordered: true,
  showIndexColumn: false,
  canResize: false,
  rowKey: 'id',
  rowClassName: getRowClassName,
  rowSelection: {
    type: 'radio',
  },
  clickToRowSelect: true,
  pagination: {
    pageSize: 20,
    showQuickJumper: true,
  },
  actionColumn: {
    width: 190,
    title: '操作',
    dataIndex: 'action',
    key: 'action',
  },
  scroll: { x: 'max-content' },
});

let localOnly = false;

/** 只换目录时不用重新请求 */
async function handleFolderChange(value: string) {
  folder.value = value;
  localOnly = true;
  const loading = reload({ page: 1 });
  localOnly = false;
  await loading;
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
  isFilling = true;
  try {
    await getForm().setFieldsValue(
      Object.fromEntries(FORM_FIELDS.map((key) => [key, filter[key]])),
    );
  } finally {
    isFilling = false;
  }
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
  try {
    setSelectedRowKeys([key]);
  } catch {
    // ignore
  }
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
  :deep(.ant-table-thead > tr > th) {
    white-space: nowrap !important;
  }

  // 1. 安全隐蔽选择列，避免破坏 Ant Design 内部 colgroup 布局与 DOM 同步
  :deep(.ant-table-selection-column),
  :deep(.ant-table-selection-col) {
    visibility: hidden !important;
    width: 0 !important;
    min-width: 0 !important;
    max-width: 0 !important;
    padding: 0 !important;
    overflow: hidden !important;
    border-right: none !important;
  }
}
</style>
