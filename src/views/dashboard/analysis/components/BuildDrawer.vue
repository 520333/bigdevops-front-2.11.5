<template>
  <Drawer v-model:open="visible" :title="title" :width="480">
    <div class="mb-3 flex items-center gap-2">
      <Input v-model:value="keyword" allowClear placeholder="搜索服务或项目" />
      <Select v-if="filterable" v-model:value="result" class="!w-32" :options="resultOptions" />
    </div>
    <Spin :spinning="loading">
      <BuildList :items="shownItems" emptyText="没有符合条件的记录" @select="openBuild" />
    </Spin>
    <div v-if="items.length >= 200" class="mt-2 text-xs text-center">只显示最近 200 条</div>
  </Drawer>
  <JobLogDrawer @register="registerLogDrawer" />
</template>
<script lang="ts" setup>
  import { computed, defineAsyncComponent, onDeactivated, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { Drawer, Input, Select, Spin } from 'ant-design-vue';
  import { useDrawer } from '@/components/Drawer';
  import { usePermission } from '@/hooks/web/usePermission';
  import type { DashboardBuild } from '@/api/dashboard';
  import { canVisitPath, getBuildStatus } from '../dashboard.data';
  import BuildList from './BuildList.vue';

  // 体积较大，不阻塞首屏
  const JobLogDrawer = defineAsyncComponent(() => import('@/views/cicd/baseline/JobLogDrawer.vue'));

  const router = useRouter();
  const { hasPermission } = usePermission();
  const [registerLogDrawer, { openDrawer: openLogDrawer }] = useDrawer();

  const visible = ref(false);
  const loading = ref(false);
  const title = ref('');
  const filterable = ref(false);
  const keyword = ref('');
  const result = ref('');
  const items = ref<DashboardBuild[]>([]);

  const resultOptions = computed(() => [
    { label: '全部结果', value: '' },
    ...[...new Set(items.value.map((item) => item.result))].map((value) => ({
      label: getBuildStatus(value).label,
      value,
    })),
  ]);
  const shownItems = computed(() => {
    const text = keyword.value.trim().toLowerCase();
    return items.value.filter(
      (item) =>
        (!result.value || item.result === result.value) &&
        `${item.projectName}/${item.name}`.toLowerCase().includes(text),
    );
  });

  let requestId = 0;
  /** byResult：是否可以按构建结果筛选 */
  async function open(text: string, load: () => Promise<DashboardBuild[]>, byResult = false) {
    const id = ++requestId;
    visible.value = loading.value = true;
    title.value = text;
    filterable.value = byResult;
    keyword.value = result.value = '';
    items.value = [];
    try {
      const list = await load();
      if (id === requestId) items.value = list || [];
    } finally {
      if (id === requestId) loading.value = false;
    }
  }

  /** 查看构建日志；没有日志权限或还没有构建过时，转到服务基线页 */
  function openBuild(item: DashboardBuild) {
    if (item.buildNumber && hasPermission('GET:/api/cicd/getJenkinsBuildLogs')) {
      openLogDrawer(true, {
        instanceId: item.instanceId,
        jobName: item.name,
        folder: item.projectName,
        projectName: item.projectName,
        buildNumber: item.buildNumber,
        triggerBuild: false,
      });
    } else if (canVisitPath(router, '/cicd/baseline')) {
      router.push({
        path: '/cicd/baseline',
        query: { instanceId: item.instanceId, name: item.name },
        state: { applyQuery: true },
      });
    }
  }

  // 页面有缓存，离开时要关掉，否则会盖在新页面上
  onDeactivated(() => (visible.value = false));

  defineExpose({ open, openBuild });
</script>
