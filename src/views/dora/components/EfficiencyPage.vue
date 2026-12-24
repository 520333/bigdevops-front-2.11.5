<template>
  <PageWrapper :title="title">
    <template #extra>
      <a-button preIcon="ant-design:redo-outlined" :loading="loading" @click="emit('reload')">
        刷新
      </a-button>
    </template>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <Segmented v-model:value="efficiencyFilter.days" :options="DAYS" />
      <Select
        :value="efficiencyFilter.env ?? data?.env ?? ''"
        class="!w-36"
        :options="envOptions"
        @change="(value) => (efficiencyFilter.env = String(value))"
      />
      <Select
        v-model:value="efficiencyFilter.project"
        class="!w-52"
        showSearch
        :options="projectOptions"
      />
      <span v-if="data" class="text-xs page-soft">
        {{
          data.syncedAt
            ? `${formatAgo(data.syncedAt)}从 Jenkins 同步`
            : '还没有从 Jenkins 同步，请检查 Jenkins 实例是否连接正常'
        }}
      </span>
    </div>

    <Alert v-if="errorText" type="error" show-icon :message="errorText" class="!mb-4" />
    <Skeleton v-if="!data && !errorText" active :paragraph="{ rows: 10 }" />
    <slot v-if="data"></slot>
  </PageWrapper>
</template>
<script lang="ts" setup>
  import { computed } from 'vue';
  import { Alert, Segmented, Select, Skeleton } from 'ant-design-vue';
  import { PageWrapper } from '@/components/Page';
  import type { EfficiencyOverview } from '@/api/dashboard';
  import { formatAgo } from '@/views/dashboard/analysis/dashboard.data';
  import { efficiencyFilter } from '../useEfficiency';

  const props = defineProps<{
    title: string;
    data?: EfficiencyOverview;
    loading: boolean;
    errorText: string;
  }>();
  const emit = defineEmits<{ reload: [] }>();

  const DAYS = [
    { label: '近 7 天', value: 7 },
    { label: '近 30 天', value: 30 },
    { label: '近 12 周', value: 84 },
  ];
  const ENV_NAMES: Record<string, string> = {
    dev: '开发环境',
    test: '测试环境',
    stage: '预发环境',
    uat: '验收环境',
    pre: '预生产环境',
    prod: '生产环境',
  };
  const envOptions = computed(() => [
    { label: '全部环境', value: '' },
    ...(props.data?.envs || []).map((env) => ({ label: ENV_NAMES[env] || env, value: env })),
  ]);
  const projectOptions = computed(() => [
    { label: '全部项目', value: '' },
    ...(props.data?.projects || []).map((project) => ({ label: project, value: project })),
  ]);
</script>
<style lang="less" scoped>
  .page-soft {
    color: var(--text-color-soft);
  }
</style>
