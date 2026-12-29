<template>
  <BasicDrawer v-bind="$attrs" @register="registerDrawer" rootClassName="build-log-drawer"
    :width="fullscreen ? '100%' : '75%'" @close="handleClose"
    @visible-change="(vis: boolean) => !vis && handleClose()">
    <template #title>
      <div class="flex items-center justify-between gap-4">
        <div class="flex items-center gap-3 min-w-0">
          <span class="font-bold truncate" :title="jobName">{{ jobName }}</span>
          <a-select :value="buildNumber || undefined" size="small" class="w-24 shrink-0" optionLabelProp="label"
            :dropdownMatchSelectWidth="160" :loading="historyLoading"
            placeholder="选择构建" @change="handleBuildNumberChange">
            <a-select-option v-for="item in historyList" :key="item.buildNumber" :value="item.buildNumber"
              :label="`#${item.buildNumber}`">
              <div class="flex items-center justify-between gap-2">
                <span>#{{ item.buildNumber }}</span>
                <span class="text-xs" :style="{ color: getBuildStatus(item.result || 'BUILDING').color }">
                  {{ getBuildStatus(item.result || 'BUILDING').label }}
                </span>
              </div>
            </a-select-option>
          </a-select>
          <Tag v-if="isRunning" color="processing" class="m-0 shrink-0">{{ queueId ? '排队中' : '构建中' }}</Tag>
          <Tag v-else-if="buildResult" :color="getBuildStatus(buildResult).tag" class="m-0 shrink-0">
            {{ getBuildStatus(buildResult).label }}
          </Tag>
        </div>
        <Space size="small" class="shrink-0">
          <Button v-if="canAnalyze" size="small" type="primary" :loading="analyzing" @click="handleAnalyze">
            AI 分析
          </Button>
          <a-popconfirm v-if="isRunning || canceling" title="确认取消当前 Jenkins 构建任务？" ok-text="确认取消" cancel-text="暂不取消"
            @confirm="handleStopBuild">
            <Button size="small" danger :loading="canceling">取消构建</Button>
          </a-popconfirm>
        </Space>
      </div>
    </template>

    <div class="h-full flex flex-col">
      <!-- 构建信息和日志操作 -->
      <div
        class="shrink-0 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-6 py-2 text-xs text-gray-500 dark:text-gray-400">
        <div class="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span v-if="currentBuildTriggerUser">触发人 {{ currentBuildTriggerUser }}</span>
          <span v-if="buildDuration">耗时 {{ buildDuration }}</span>
          <a-popover v-if="currentBuildCommits.length" trigger="click" placement="bottomLeft"
            :overlayStyle="{ width: '520px', maxWidth: '90vw' }">
            <template #content>
              <div class="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
                <div v-for="c in currentBuildCommits" :key="c.commitId" class="py-2 text-xs">
                  <div class="break-words leading-relaxed">{{ c.message || '无提交说明' }}</div>
                  <div class="mt-0.5 text-gray-400">
                    <span class="font-mono">{{ c.shortId }}</span> · {{ c.author || '未知作者' }}
                    <template v-if="c.date"> · {{ formatCommitDate(c.date) }}</template>
                  </div>
                </div>
              </div>
            </template>
            <a>{{ currentBuildCommits.length }} 次提交</a>
          </a-popover>
          <a-popover v-if="currentBuildParams.length" trigger="click" placement="bottomLeft"
            :overlayStyle="{ width: '720px', maxWidth: '90vw' }">
            <template #content>
              <div class="max-h-80 overflow-y-auto">
                <div v-for="param in currentBuildParams" :key="param.name"
                  class="group flex items-start gap-3 py-1.5 text-xs border-b last:border-b-0 border-gray-100 dark:border-gray-800">
                  <span class="w-40 shrink-0 break-all text-gray-500">{{ param.name }}</span>
                  <span class="flex-1 font-mono break-all">{{ hasValue(param.value) ? param.value : '-' }}</span>
                  <a v-if="hasValue(param.value)" class="shrink-0 opacity-0 group-hover:opacity-100"
                    @click="copyText(String(param.value))">复制</a>
                </div>
              </div>
            </template>
            <a>{{ currentBuildParams.length }} 个构建参数</a>
          </a-popover>
        </div>
        <div class="flex items-center gap-4">
          <a-checkbox v-model:checked="autoScroll" class="text-xs">自动滚动</a-checkbox>
          <a @click="fetchLogs(true)">刷新</a>
          <a @click="fullscreen = !fullscreen">{{ fullscreen ? '退出全屏' : '全屏' }}</a>
        </div>
      </div>

      <!-- 流水线阶段 -->
      <div v-if="stageList.length" class="shrink-0 flex items-center px-6 pb-3 pt-1 overflow-x-auto text-xs">
        <template v-for="(stg, index) in stageList" :key="stg.id">
          <span v-if="index" class="w-6 h-px mx-2 shrink-0 bg-gray-300 dark:bg-zinc-600"></span>
          <span class="shrink-0 flex items-center gap-1.5" :title="getStage(stg.status).label">
            <span class="w-2 h-2 rounded-full" :class="getStage(stg.status).dot"></span>
            <span :class="getStage(stg.status).text">{{ stg.name }}</span>
            <span class="text-gray-400">{{ formatDuration(stg.durationMillis) }}</span>
          </span>
        </template>
      </div>

      <BuildAnalysisPanel v-if="analysis" class="mx-6" :data="analysis" @close="analysis = null" />
      <div class="flex-1 min-h-0 p-2 build-log-terminal">
        <div ref="terminalRef" class="w-full h-full"></div>
      </div>
    </div>
  </BasicDrawer>
</template>

<script lang="ts" setup>
import { ref, computed, watch, onBeforeUnmount, nextTick } from 'vue';
import {
  Tag,
  Checkbox as ACheckbox,
  Popconfirm as APopconfirm,
  Space,
  Select as ASelect,
  SelectOption as ASelectOption,
  Popover as APopover,
} from 'ant-design-vue';
import { Button } from '@/components/Button';
import { BasicDrawer, useDrawerInner } from '@/components/Drawer';
import { copyText } from '@/utils/copyTextToClipboard';
import {
  getJenkinsBuildLogs,
  triggerJenkinsBuild,
  stopJenkinsBuild,
  getJenkinsJobBuildHistory,
  getJenkinsJobStageView,
  analyzeJenkinsBuild,
  type JenkinsBuildAnalysis,
  type JobBuildHistoryItem,
  type JobBuildParamKV,
  type JobCommitItem,
} from '@/api/cicd';
import { useMessage } from '@/hooks/web/useMessage';
import { getBuildStatus } from '@/views/dashboard/analysis/dashboard.data';
import dayjs from 'dayjs';
import BuildAnalysisPanel from './BuildAnalysisPanel.vue';

import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';

const emit = defineEmits(['close', 'register', 'success']);
const { createMessage } = useMessage();

const instanceId = ref<number>(0);
const jobName = ref<string>('');
const folder = ref<string>('');
const projectName = ref<string>('');
const stageList = ref<any[]>([]);

const RUNNING_STAGE = {
  label: '运行中',
  dot: 'bg-sky-500 animate-pulse',
  text: 'text-sky-600 dark:text-sky-400',
};
const FAILED_STAGE = {
  label: '失败',
  dot: 'bg-red-500',
  text: 'font-bold text-red-600 dark:text-red-400',
};
const STAGE_STATUS: Record<string, { label: string; dot: string; text: string }> = {
  SUCCESS: { label: '成功', dot: 'bg-green-500', text: '' },
  IN_PROGRESS: RUNNING_STAGE,
  BUILDING: RUNNING_STAGE,
  FAILED: FAILED_STAGE,
  FAILURE: FAILED_STAGE,
  UNSTABLE: { label: '不稳定', dot: 'bg-amber-500', text: '' },
  ABORTED: { label: '已中止', dot: 'bg-gray-400', text: 'text-gray-500' },
};
const getStage = (status: string) =>
  STAGE_STATUS[status] || {
    label: '未执行',
    dot: 'border border-gray-400',
    text: 'text-gray-400',
  };

function formatDuration(ms: number) {
  if (!ms || ms <= 0) return '';
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h${minutes % 60}m`;
}

async function fetchStages() {
  if (!instanceId.value || !jobName.value || queueId.value) return;
  try {
    const res: any = await getJenkinsJobStageView({
      instanceId: instanceId.value,
      jobName: jobName.value,
      folder: folder.value,
      projectName: projectName.value || folder.value,
      buildNumber: buildNumber.value > 0 ? buildNumber.value : undefined,
    });
    stageList.value = res?.stages || [];
  } catch {
    stageList.value = [];
  }
}
const buildNumber = ref<number>(0);
// 刚触发、还在排队时只有排队号，没有构建号
const queueId = ref<number>(0);
let queueTipShown = false;
const isRunning = ref<boolean>(false);
const canceling = ref<boolean>(false);
const buildResult = ref<string>('');
const logOffset = ref<number>(0);
const autoScroll = ref<boolean>(true);
const fullscreen = ref<boolean>(false);
const loading = ref<boolean>(false);
const terminalRef = ref<HTMLElement | null>(null);

const historyLoading = ref<boolean>(false);
const historyList = ref<JobBuildHistoryItem[]>([]);
const currentBuildParams = ref<JobBuildParamKV[]>([]);
const currentBuildTriggerUser = ref<string>('');
const currentBuildCommits = ref<JobCommitItem[]>([]);
// 构建中的耗时还不准确，结束后再显示
const buildDuration = computed(() => {
  const cur = historyList.value.find((item) => item.buildNumber === buildNumber.value);
  return cur && !isRunning.value ? formatDuration(cur.duration) : '';
});

const hasValue = (value: any) => value !== undefined && value !== '';

function formatCommitDate(val: string) {
  if (!val) return '';
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const d = dayjs(trimmed);
    if (d.isValid()) {
      return d.format('YYYY-MM-DD HH:mm:ss');
    }
  } catch {
    // ignore
  }
  return trimmed.replace(/\s*[\+\-]\d{4}$/, '');
}

const analysis = ref<JenkinsBuildAnalysis | null>(null);
const analyzing = ref<boolean>(false);
let analyzeSeq = 0;
const canAnalyze = computed(
  () =>
    !isRunning.value &&
    buildNumber.value > 0 &&
    ['FAILURE', 'UNSTABLE', 'ABORTED'].includes(buildResult.value),
);

// 换了任务或构建号，之前的分析就不再适用
function resetAnalysis() {
  analyzeSeq++;
  analysis.value = null;
  analyzing.value = false;
}
watch([instanceId, folder, jobName, buildNumber], resetAnalysis);

async function handleAnalyze() {
  const seq = ++analyzeSeq;
  analyzing.value = true;
  try {
    const res = await analyzeJenkinsBuild({
      instanceId: instanceId.value,
      jobName: jobName.value,
      folder: folder.value,
      projectName: projectName.value,
      buildNumber: buildNumber.value,
    });
    if (seq === analyzeSeq) analysis.value = res;
  } catch {
    // 请求封装里已经提示过错误
  } finally {
    if (seq === analyzeSeq) analyzing.value = false;
  }
}

let term: Terminal | null = null;
let fitAddon: FitAddon | null = null;
let timer: any = null;
let resizeObserver: ResizeObserver | null = null;

const spinnerFrames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
let spinnerIndex = 0;
let hasActiveSpinner = false;
let spinnerInterval: any = null;

function removeSpinner() {
  if (hasActiveSpinner && term) {
    term.write('\r\x1b[K');
    hasActiveSpinner = false;
  }
}

function renderSpinner() {
  if (!isRunning.value || !term) {
    removeSpinner();
    return;
  }
  const frame = spinnerFrames[spinnerIndex % spinnerFrames.length];
  spinnerIndex++;
  term.write(`\r\x1b[K\x1b[36;1m${frame} \x1b[0m`);
  hasActiveSpinner = true;
}

function startSpinnerAnimation() {
  stopSpinnerAnimation();
  spinnerInterval = setInterval(() => {
    if (isRunning.value && term) {
      renderSpinner();
    } else {
      stopSpinnerAnimation();
    }
  }, 120);
}

function stopSpinnerAnimation() {
  if (spinnerInterval) {
    clearInterval(spinnerInterval);
    spinnerInterval = null;
  }
  removeSpinner();
}

function initTerminal() {
  if (term) {
    term.dispose();
    term = null;
  }

  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }

  term = new Terminal({
    cursorBlink: false,
    cursorStyle: 'underline',
    fontSize: 13,
    lineHeight: 1.25,
    letterSpacing: 0,
    fontFamily:
      'Consolas, Menlo, Monaco, "Courier New", "PingFang SC", "Microsoft YaHei", monospace',
    disableStdin: true,
    convertEol: true,
    theme: {
      background: '#030712',
      foreground: '#d1d5db',
    },
  });

  fitAddon = new FitAddon();
  term.loadAddon(fitAddon);

  if (terminalRef.value) {
    term.open(terminalRef.value);
    fitAddon.fit();

    resizeObserver = new ResizeObserver(() => {
      try {
        if (fitAddon && term && terminalRef.value && terminalRef.value.clientWidth > 0) {
          fitAddon.fit();
        }
      } catch {
        // ignore
      }
    });
    resizeObserver.observe(terminalRef.value);
  }

  window.addEventListener('resize', handleResize);

  setTimeout(() => {
    handleResize();
  }, 150);
  setTimeout(() => {
    handleResize();
  }, 350);
}

function handleResize() {
  if (fitAddon && term && terminalRef.value && terminalRef.value.clientWidth > 0) {
    try {
      fitAddon.fit();
    } catch {
      // ignore
    }
  }
}

async function fetchBuildHistory() {
  if (!instanceId.value || !jobName.value) return;
  historyLoading.value = true;
  try {
    const res: any = await getJenkinsJobBuildHistory({
      instanceId: instanceId.value,
      jobName: jobName.value,
      folder: folder.value,
      projectName: projectName.value,
      limit: 25,
    });
    historyList.value = res?.items || [];
    // 排队时不能选中上一次构建，否则会把旧日志当成这次的
    if (!queueId.value && !(buildNumber.value > 0) && historyList.value.length > 0) {
      buildNumber.value = historyList.value[0].buildNumber;
    }
    updateCurrentBuildMeta();
  } catch {
    // ignore
  } finally {
    historyLoading.value = false;
  }
}

function handleBuildNumberChange(val: number) {
  queueId.value = 0;
  buildNumber.value = val;
  updateCurrentBuildMeta();
  fetchStages();
  fetchLogs(true);
  if (isRunning.value) {
    startTimer();
  } else {
    stopTimer();
  }
}

// Jenkins 返回的提交是旧的在前；先反转，时间相同的提交也能保持新的在前
function sortCommitsNewestFirst(commits: JobCommitItem[]) {
  return [...commits]
    .reverse()
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function updateCurrentBuildMeta() {
  const cur = historyList.value.find(
    (item) => Number(item.buildNumber) === Number(buildNumber.value),
  );
  if (cur) {
    currentBuildParams.value = cur.paramList || [];
    currentBuildTriggerUser.value = cur.triggerUser || '';
    currentBuildCommits.value = sortCommitsNewestFirst(cur.commits || []);
    buildResult.value = cur.result || '';
    isRunning.value = cur.building || cur.result === 'BUILDING';
  } else {
    currentBuildParams.value = [];
    currentBuildCommits.value = [];
    currentBuildTriggerUser.value = '';
  }
}

const [registerDrawer] = useDrawerInner(async (data) => {
  instanceId.value = data.instanceId;
  const rawJobName = data.jobName || '';
  jobName.value = rawJobName.includes('/') ? rawJobName.split('/').pop()! : rawJobName;
  folder.value = data.folder || (rawJobName.includes('/') ? rawJobName.split('/')[0] : '');
  projectName.value = data.projectName || folder.value;
  buildNumber.value = data.buildNumber || 0;
  queueId.value = 0;
  queueTipShown = false;
  isRunning.value = false;
  canceling.value = false;
  buildResult.value = '';
  logOffset.value = 0;
  loading.value = true;
  historyList.value = [];
  currentBuildParams.value = [];
  currentBuildTriggerUser.value = '';
  currentBuildCommits.value = [];
  stageList.value = [];
  if (!data.triggerBuild) fetchStages();
  stopTimer();
  stopSpinnerAnimation();

  await nextTick();
  initTerminal();

  if (data.triggerBuild) {
    try {
      const triggerRes: any = await triggerJenkinsBuild({
        instanceId: data.instanceId,
        jobName: data.jobName,
        folder: data.folder,
        projectName: data.projectName || data.folder,
        branch: data.branch || '',
        customParams: data.customParams || {},
        createUserName: data.createUserName || '',
      });
      buildNumber.value = triggerRes.buildNumber || 0;
      queueId.value = buildNumber.value > 0 ? 0 : triggerRes.queueId || 0;
      createMessage.success('Jenkins 构建流程调度成功！');
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      if (errMsg.includes('invalid character') || errMsg.includes('解析远程任务定义发生奔溃')) {
        createMessage.error(
          `触发构建失败: 远端 Jenkins 任务 [${data.jobName}] 对象可能未在 Jenkins 中就绪或响应 404，请确认该 Job 配置是否正常。`,
        );
      } else {
        createMessage.error('触发构建失败: ' + errMsg);
      }
      loading.value = false;
      return;
    }
  }

  await fetchBuildHistory();
  fetchLogs(true);
  startTimer();
});

async function fetchLogs(reset = false) {
  if (reset) {
    logOffset.value = 0;
    queueTipShown = false;
    stopSpinnerAnimation();
    if (term) {
      term.clear();
    }
  }
  try {
    handleResize();
    const res: any = await getJenkinsBuildLogs({
      instanceId: instanceId.value,
      jobName: jobName.value,
      folder: folder.value,
      projectName: projectName.value,
      buildNumber: buildNumber.value,
      queueId: queueId.value || undefined,
      offset: logOffset.value,
    });

    if (res) {
      const wasQueued = queueId.value > 0;
      if (wasQueued && !res.buildNumber) {
        showQueueState(res);
        return;
      }
      if (res.buildNumber && (!buildNumber.value || buildNumber.value <= 0)) {
        buildNumber.value = res.buildNumber;
        queueId.value = 0;
        wasQueued ? fetchBuildHistory() : updateCurrentBuildMeta();
        fetchStages();
      }
      if (res.content && term) {
        removeSpinner();
        term.write(res.content);
      }
      logOffset.value = res.offset || 0;

      const finishedStatuses = ['SUCCESS', 'FAILURE', 'ABORTED', 'UNSTABLE', 'CANCELLED', 'NOT_BUILT'];
      if (res.result && finishedStatuses.includes(String(res.result).toUpperCase())) {
        const wasRunning = isRunning.value;
        isRunning.value = false;
        buildResult.value = String(res.result).toUpperCase();
        if (wasRunning) {
          fetchStages();
          emit('success');
        }
      } else {
        isRunning.value = res.isRunning ?? res.building ?? true;
        buildResult.value = res.result || 'BUILDING';
      }

      if (isRunning.value) {
        renderSpinner();
        if (!spinnerInterval) {
          startSpinnerAnimation();
        }
      } else {
        stopSpinnerAnimation();
        if (buildResult.value === 'SUCCESS') {
          term?.write('\x1b[32;1m✔ Jenkins Pipeline executed successfully!\x1b[0m\r\n');
        } else if (buildResult.value === 'FAILURE') {
          term?.write('\x1b[31;1m✖ Jenkins Pipeline build failed!\x1b[0m\r\n');
        } else if (buildResult.value === 'ABORTED') {
          term?.write('\x1b[33;1m⚠ Jenkins Pipeline build was cancelled (ABORTED).\x1b[0m\r\n');
        }
      }

      handleResize();

      if (autoScroll.value && term) {
        term.scrollToBottom();
      }
    }
  } catch {
    // ignore
  } finally {
    loading.value = false;
  }
}

// 还没有构建号：显示排队中，或者排队时被取消
function showQueueState(res: any) {
  isRunning.value = !!res.isRunning;
  buildResult.value = isRunning.value ? '' : 'NOT_BUILT';
  removeSpinner();
  if (res.content && !queueTipShown) {
    term?.write(res.content);
    queueTipShown = isRunning.value;
  }
  if (isRunning.value) {
    if (!spinnerInterval) startSpinnerAnimation();
  } else {
    stopTimer();
    stopSpinnerAnimation();
    emit('success');
  }
}

async function handleStopBuild() {
  if (!instanceId.value || !jobName.value) return;
  canceling.value = true;
  try {
    await stopJenkinsBuild({
      instanceId: instanceId.value,
      jobName: jobName.value,
      folder: folder.value,
      projectName: projectName.value,
      buildNumber: buildNumber.value,
      queueId: queueId.value || undefined,
    });
    createMessage.success('已发送取消构建指令！');
    fetchLogs(true);
  } catch (err: any) {
    createMessage.error('取消构建失败: ' + (err?.message || err));
  } finally {
    canceling.value = false;
  }
}

function startTimer() {
  stopTimer();
  timer = setInterval(() => {
    if (isRunning.value || logOffset.value === 0) {
      fetchLogs(false);
      fetchStages();
    } else {
      stopTimer();
    }
  }, 2000);
}

function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function handleClose() {
  resetAnalysis();
  stopTimer();
  stopSpinnerAnimation();
  window.removeEventListener('resize', handleResize);
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (term) {
    term.dispose();
    term = null;
  }
  emit('close');
}

onBeforeUnmount(() => {
  stopTimer();
  stopSpinnerAnimation();
  window.removeEventListener('resize', handleResize);
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (term) {
    term.dispose();
    term = null;
  }
});
</script>

<style lang="less">
/* 抽屉渲染在 body 下，scoped 样式不生效，用类名限定范围 */
.build-log-drawer {
  .ant-drawer-body {
    padding: 0;
    overflow: hidden;
  }

  .ant-drawer-body .scroll-container {
    .scrollbar__wrap {
      height: 100%;
      padding: 0 !important;
      overflow: hidden !important;
    }

    .scrollbar__view {
      height: 100%;
    }

    > .scrollbar__bar {
      display: none;
    }
  }

  .build-log-terminal,
  .xterm .xterm-viewport {
    background-color: #030712 !important;
  }

  .xterm-cursor-layer,
  .xterm-cursor {
    display: none !important;
  }
}
</style>
