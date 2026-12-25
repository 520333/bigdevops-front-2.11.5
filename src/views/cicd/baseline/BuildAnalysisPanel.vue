<template>
  <div
    class="shrink-0 mb-2 p-3 rounded bg-white dark:bg-zinc-900 text-xs text-gray-700 dark:text-gray-200"
  >
    <div class="flex items-center justify-between gap-2">
      <Space size="small" class="flex-wrap">
        <Tag :color="data.category === '无法判断' ? 'default' : 'red'" class="m-0">
          {{ data.category }}
        </Tag>
        <span class="text-sm font-bold">{{ data.reason }}</span>
      </Space>
      <Button type="text" size="small" @click="emit('close')">收起</Button>
    </div>
    <div class="flex flex-wrap gap-x-6 gap-y-1 mt-2">
      <span v-if="data.stage">失败阶段：{{ data.stage }}</span>
      <span v-if="data.owner">建议处理人：{{ data.owner }}</span>
      <span v-if="data.retry">重新构建：{{ data.retry }}</span>
    </div>
    <div v-if="data.suggestion" class="mt-1 whitespace-pre-wrap"
      >处理建议：{{ data.suggestion }}</div
    >
    <div
      v-if="data.evidence.length"
      class="mt-2 max-h-48 overflow-auto rounded border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-950 py-1 font-mono"
    >
      <div
        v-for="line in data.evidence"
        :key="line.no"
        class="flex gap-3 px-2 leading-5"
        :class="line.hit ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300' : ''"
      >
        <span class="w-12 shrink-0 text-right text-gray-400 select-none">{{ line.no }}</span>
        <span class="whitespace-pre-wrap break-all">{{ line.text }}</span>
      </div>
    </div>
    <div v-else class="mt-2 text-amber-600">AI 没有给出能核对的日志行，请谨慎参考。</div>
    <div class="mt-1 text-gray-400">
      由 {{ data.model }} 分析，仅供参考，请以原始日志为准。
      <span v-if="data.truncated">日志较长，只分析了失败位置附近的部分。</span>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { Space, Tag } from 'ant-design-vue';
  import { Button } from '@/components/Button';
  import type { JenkinsBuildAnalysis } from '@/api/cicd';

  defineProps<{ data: JenkinsBuildAnalysis }>();
  const emit = defineEmits(['close']);
</script>
