<!-- 实时日志抽屉：负责连接、显示、搜索和下载，看哪里的日志由使用方通过 source 插槽和 getSource 决定 -->
<template>
  <Drawer
    :open="open"
    :width="fullscreen ? '100%' : '75%'"
    :body-style="{ padding: 0, overflow: 'hidden' }"
    destroy-on-close
    @close="emit('update:open', false)"
    @after-open-change="fit"
  >
    <template #title>
      <div class="flex items-center gap-3">
        <span class="font-bold truncate" :title="title">{{ title }}</span>
        <span v-if="shownStatus" class="shrink-0 flex items-center gap-1.5 text-xs font-normal">
          <span class="w-2 h-2 rounded-full" :class="STATUS[shownStatus].dot"></span>
          <span class="text-gray-500 dark:text-gray-400">{{ STATUS[shownStatus].label }}</span>
          <a v-if="shownStatus === 'closed'" class="ml-1" @click="connect">重新连接</a>
        </span>
      </div>
    </template>

    <div class="h-full flex flex-col">
      <div
        class="shrink-0 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-2 text-xs text-gray-500 dark:text-gray-400"
      >
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">
          <slot name="source"></slot>
          <Select
            v-model:value="tailLines"
            size="small"
            class="w-24"
            title="先显示最近多少行"
            :options="TAIL_OPTIONS"
            @change="connect"
          />
        </div>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div class="flex items-center gap-2">
            <Input
              v-model:value="keyword"
              size="small"
              class="!w-44"
              placeholder="搜索日志"
              allow-clear
              @change="search('next', true)"
              @press-enter="search('next')"
            />
            <template v-if="keyword">
              <a title="上一个" @click="search('previous')">↑</a>
              <a title="下一个" @click="search('next')">↓</a>
            </template>
          </div>
          <Checkbox v-model:checked="autoScroll" class="text-xs">自动滚动</Checkbox>
          <a @click="connect">刷新</a>
          <a @click="clear">清屏</a>
          <a @click="download">下载</a>
          <a @click="fullscreen = !fullscreen">{{ fullscreen ? '退出全屏' : '全屏' }}</a>
        </div>
      </div>
      <div class="flex-1 min-h-0 p-2 log-drawer-terminal">
        <div ref="terminalRef" class="w-full h-full"></div>
      </div>
    </div>
  </Drawer>
</template>

<script lang="ts" setup>
  import { computed, onUnmounted, ref, watch } from 'vue';
  import { Checkbox, Drawer, Input, message, Select } from 'ant-design-vue';
  import { Terminal } from 'xterm';
  import { FitAddon } from 'xterm-addon-fit';
  import { SearchAddon } from 'xterm-addon-search';
  import 'xterm/css/xterm.css';
  import { useGlobSetting } from '@/hooks/setting';
  import { getToken } from '@/utils/auth';
  import type { LogSource } from './types';

  defineOptions({ name: 'LogDrawer' });

  const props = defineProps<{
    open: boolean;
    title: string;
    /** 下载的文件名，不含时间和后缀 */
    fileName: string;
    /** 返回要连接的来源；还不能连接时返回给用户的提示 */
    getSource: () => LogSource | string;
    /** 正在准备来源，例如查询 Pod 列表 */
    loading?: boolean;
  }>();
  const emit = defineEmits<{ 'update:open': [value: boolean] }>();

  const STATUS = {
    connecting: { label: '连接中', dot: 'bg-amber-500 animate-pulse' },
    live: { label: '实时', dot: 'bg-green-500' },
    closed: { label: '已断开', dot: 'bg-gray-400' },
  };
  const TAIL_OPTIONS = ['100', '200', '500', '1000'].map((value) => ({
    label: `${value} 行`,
    value,
  }));
  // 下载用的内容最多保留这么多字符，长时间开着也不会一直占用内存
  const MAX_CONTENT = 10 * 1024 * 1024;

  const { apiUrl = '' } = useGlobSetting();
  const status = ref<keyof typeof STATUS>();
  const shownStatus = computed(() => (props.loading ? 'connecting' : status.value));
  const tailLines = ref('200');
  const autoScroll = ref(true);
  const fullscreen = ref(false);
  const keyword = ref('');

  const terminalRef = ref<HTMLElement>();
  let term: Terminal | null = null;
  let fitAddon: FitAddon | null = null;
  let searchAddon: SearchAddon | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let ws: WebSocket | null = null;
  let content = '';

  function write(text: string) {
    content += text;
    if (content.length > MAX_CONTENT) content = content.slice(-MAX_CONTENT / 2);
    term?.write(text, () => autoScroll.value && term?.scrollToBottom());
  }

  function clear() {
    content = '';
    term?.reset();
  }

  // 抽屉滑出来的过程中量不出字符大小，所以打开完成后还要调整一次
  function fit() {
    if (terminalRef.value?.clientWidth) fitAddon?.fit();
  }

  function createTerminal(element: HTMLElement) {
    term = new Terminal({
      cursorInactiveStyle: 'none',
      fontSize: 13,
      lineHeight: 1.25,
      fontFamily:
        'Consolas, Menlo, Monaco, "Courier New", "PingFang SC", "Microsoft YaHei", monospace',
      disableStdin: true,
      convertEol: true,
      scrollback: 5000,
      theme: {
        background: '#030712',
        foreground: '#d1d5db',
        cursor: 'transparent',
        // 默认的红和蓝在深色底上看不清
        red: '#f87171',
        blue: '#60a5fa',
      },
    });
    fitAddon = new FitAddon();
    searchAddon = new SearchAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(searchAddon);
    term.open(element);
    resizeObserver = new ResizeObserver(fit);
    resizeObserver.observe(element);
    // 抽屉的内容渲染出来之前可能已经收到日志
    if (content) term.write(content);
  }

  function disposeTerminal() {
    resizeObserver?.disconnect();
    term?.dispose();
    resizeObserver = term = fitAddon = searchAddon = null;
  }

  function disconnect() {
    if (ws) {
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
      ws.close();
      ws = null;
    }
    status.value = undefined;
  }

  function getUrl({ path, params }: LogSource) {
    const url = new URL(`${apiUrl.replace(/\/$/, '')}${path}`, window.location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.search = new URLSearchParams({
      ...params,
      tailLines: tailLines.value,
      token: String(getToken() || ''),
    }).toString();
    return url.href;
  }

  function connect() {
    disconnect();
    clear();
    if (!props.open) return;
    const source = props.getSource();
    if (typeof source === 'string') {
      write(`${source}\r\n`);
      return;
    }
    status.value = 'connecting';
    ws = new WebSocket(getUrl(source));
    ws.onopen = () => (status.value = 'live');
    ws.onmessage = (event) => write(event.data);
    ws.onerror = () => write('\r\n\x1b[31m连接失败，请检查网络或稍后重新连接\x1b[0m\r\n');
    ws.onclose = () => (status.value = 'closed');
  }

  function search(direction: 'next' | 'previous', incremental = false) {
    const word = keyword.value.trim();
    if (!word) {
      term?.clearSelection();
      return;
    }
    // 定位到结果后不能再被新日志滚走
    autoScroll.value = false;
    if (direction === 'next') searchAddon?.findNext(word, { incremental });
    else searchAddon?.findPrevious(word);
  }

  function download() {
    if (!content) {
      message.warning('当前没有日志');
      return;
    }
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${props.fileName}_${Date.now()}.log`;
    link.click();
    URL.revokeObjectURL(url);
  }

  watch(terminalRef, (element) => {
    disposeTerminal();
    if (element) createTerminal(element);
  });

  watch(
    () => props.open,
    (open) => {
      disconnect();
      if (!open) return;
      clear();
      keyword.value = '';
      autoScroll.value = true;
    },
    // 比使用方调用 connect 更早执行
    { flush: 'sync' },
  );

  onUnmounted(() => {
    disconnect();
    disposeTerminal();
  });

  defineExpose({ connect });
</script>

<style lang="less" scoped>
  .log-drawer-terminal {
    background-color: #030712;

    :deep(.xterm-viewport) {
      background-color: #030712 !important;
    }

    :deep(.xterm-cursor) {
      display: none !important;
    }
  }
</style>
