<template>
  <PageWrapper :title="`欢迎回来，${userName}`">
    <template #extra>
      <a-button preIcon="ant-design:redo-outlined" :loading="loading" @click="fetchData()">
        刷新
      </a-button>
    </template>

    <Alert v-if="errorText" type="error" show-icon :message="errorText" class="!mb-4" />
    <Skeleton v-if="!data && !errorText" active :paragraph="{ rows: 10 }" />

    <template v-if="data">
      <Row :gutter="[16, 16]" class="!mb-4">
        <Col v-for="card in cards" :key="card.title" :lg="6" :sm="12" :xs="24">
          <StatCard
            :title="card.title"
            :icon="card.icon"
            :value="card.value"
            :desc="card.desc"
            :danger="card.danger"
            :clickable="!!card.onClick"
            @click="card.onClick?.()"
          />
        </Col>
      </Row>

      <div v-if="quickActions.length" class="mb-4 flex flex-wrap gap-3">
        <a-button v-for="act in quickActions" :key="act.path" :preIcon="act.icon" @click="go(act.path)">
          {{ act.title }}
        </a-button>
      </div>

      <Row :gutter="[16, 16]" class="!mb-4">
        <Col :lg="16" :xs="24">
          <TrendCard
            :trend="data.trend"
            :days="days"
            :syncedAt="data.buildSyncedAt"
            @update:days="changeDays"
            @select="openDay"
          />
        </Col>
        <Col :lg="8" :xs="24">
          <ServiceStatusCard :status="data.serviceStatus" @select="openServices" />
        </Col>
      </Row>

      <Row :gutter="[16, 16]">
        <Col :lg="14" :xs="24">
          <OrderCard :data="data" :linkable="canVisit('/workOrder/search')" @detail="openOrder" @more="goOrders" />
        </Col>
        <Col :lg="10" :xs="24">
          <Card title="最近构建" class="h-full" :bodyStyle="{ paddingTop: '8px' }">
            <BuildList :items="data.recentBuilds" emptyText="还没有构建记录" @select="openBuild" />
          </Card>
        </Col>
      </Row>
    </template>

    <Drawer v-model:open="drill.open" :title="drill.title" :width="480">
      <div class="mb-3 flex items-center gap-2">
        <Input v-model:value="drill.keyword" allowClear placeholder="搜索服务或项目" />
        <Select v-if="drill.byDay" v-model:value="drill.result" class="!w-32" :options="drillResults" />
      </div>
      <Spin :spinning="drill.loading">
        <BuildList :items="drillItems" emptyText="没有符合条件的记录" @select="openBuild" />
      </Spin>
      <div v-if="drill.items.length >= 200" class="mt-2 text-xs text-center">
        只显示最近 200 条
      </div>
    </Drawer>

    <JobLogDrawer @register="registerLogDrawer" />
    <OrderDetailDrawer v-if="orderDrawerUsed" ref="orderDrawerRef" />
  </PageWrapper>
</template>

<script setup lang="ts">
  import { computed, defineAsyncComponent, onActivated, onDeactivated, onMounted, reactive, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { until, useIntervalFn } from '@vueuse/core';
  import { Alert, Card, Col, Drawer, Input, Row, Select, Skeleton, Spin } from 'ant-design-vue';
  import { PageWrapper } from '@/components/Page';
  import { useDrawer } from '@/components/Drawer';
  import { usePermission } from '@/hooks/web/usePermission';
  import { useGo } from '@/hooks/web/usePage';
  import { useUserStore } from '@/store/modules/user';
  import {
    DashboardBuild,
    DashboardOverview,
    getDashboardBuilds,
    getDashboardOverview,
    getDashboardServices,
  } from '@/api/dashboard';
  import { getBuildStatus } from './dashboard.data';
  import StatCard from './components/StatCard.vue';
  import TrendCard from './components/TrendCard.vue';
  import ServiceStatusCard from './components/ServiceStatusCard.vue';
  import OrderCard from './components/OrderCard.vue';
  import BuildList from './components/BuildList.vue';

  defineOptions({ name: 'Analysis' });

  // 这两个抽屉体积较大，不阻塞工作台首屏
  const JobLogDrawer = defineAsyncComponent(() => import('@/views/cicd/baseline/JobLogDrawer.vue'));
  const OrderDetailDrawer = defineAsyncComponent(
    () => import('@/views/workorder/ticket/DetailDrawer.vue'),
  );

  const REFRESH_INTERVAL = 60 * 1000;

  const go = useGo();
  const router = useRouter();
  const userStore = useUserStore();
  const { hasPermission } = usePermission();

  const loading = ref(false);
  const errorText = ref('');
  const days = ref(7);
  const data = ref<DashboardOverview>();

  const userName = computed(
    () => userStore.getUserInfo?.realName || userStore.getUserInfo?.username || '',
  );

  // 用户没有对应菜单时不提供入口，避免点进去是 404
  const canVisit = (path: string) => {
    const { matched } = router.resolve(path);
    return matched.length > 0 && !matched.some((route) => route.path.startsWith('/:path'));
  };
  const linkTo = (path: string, query = '') =>
    canVisit(path) ? () => go((path + query) as any) : undefined;

  const cards = computed(() => {
    const d = data.value!;
    const failed = d.serviceStatus.FAILURE || 0;
    const building = d.serviceStatus.BUILDING || 0;
    const serviceTotal = Object.values(d.serviceStatus).reduce((sum, n) => sum + n, 0);
    const common = [
      {
        title: '待我处理的工单',
        icon: 'lucide:inbox',
        value: d.approval.total + d.action.total,
        desc: `待审批 ${d.approval.total} · 待执行 ${d.action.total}`,
        onClick: linkTo(
          '/workOrder/search',
          `?queryModel=${!d.approval.total && d.action.total ? 'Action' : 'Approval'}`,
        ),
      },
      {
        title: '构建失败的服务',
        icon: 'lucide:circle-x',
        value: failed,
        desc: building ? `${building} 个正在构建` : failed ? '最近一次构建失败' : '目前没有失败',
        danger: true,
        onClick: () => openServices('FAILURE'),
      },
    ];
    const extra = d.admin
      ? [
          {
            title: '未恢复的告警',
            icon: 'lucide:bell-ring',
            value: d.admin.alertActive,
            desc: d.admin.alertActive ? `${d.admin.alertUnclaimed} 条还没有人认领` : '目前没有告警',
            danger: true,
            onClick: linkTo('/monitor/alert_event', '?status=active'),
          },
          {
            title: '纳管主机',
            icon: 'lucide:server',
            value: d.admin.ecsTotal,
            desc: `K8s 集群 ${d.admin.k8sTotal} 个`,
            onClick: linkTo('/serviceTree/streeAsync'),
          },
        ]
      : [
          {
            title: '我发起的工单',
            icon: 'lucide:send',
            value: d.mineActive,
            desc: `进行中，累计发起 ${d.mine.total} 个`,
            onClick: linkTo('/workOrder/search', '?queryModel=mine'),
          },
          {
            title: '我可查看的服务',
            icon: 'lucide:layers',
            value: serviceTotal,
            desc: '按角色授权',
            onClick: linkTo('/cicd/baseline'),
          },
        ];
    return [...common, ...extra] as {
      title: string;
      icon: string;
      value: number;
      desc: string;
      danger?: boolean;
      onClick?: () => void;
    }[];
  });

  const quickActions = computed(() =>
    data.value?.isAdmin
      ? []
      : [
          { title: '发起工单', icon: 'lucide:file-plus', path: '/workOrder/ticket' },
          { title: '构建与日志', icon: 'lucide:rocket', path: '/cicd/baseline' },
          { title: 'K8s 容器', icon: 'lucide:box', path: '/k8s/pod' },
        ].filter((act) => canVisit(act.path)),
  );

  let requestId = 0;
  async function fetchData(silent = false) {
    const id = ++requestId;
    loading.value = !silent;
    try {
      const res = await getDashboardOverview(days.value);
      if (id !== requestId) return;
      if (!res?.trend) throw new Error('后端版本较旧，请更新后端后再查看工作台');
      // 数据没变时不重绘，避免自动刷新引起图表闪动
      if (JSON.stringify(res.trend) === JSON.stringify(data.value?.trend)) {
        res.trend = data.value!.trend;
      }
      data.value = res;
      errorText.value = '';
    } catch (err: any) {
      if (id === requestId) {
        errorText.value = err?.response?.data?.message || err?.message || '工作台数据加载失败';
      }
    } finally {
      if (id === requestId) loading.value = false;
    }
  }

  function changeDays(value: number) {
    days.value = value;
    fetchData();
  }

  const timer = useIntervalFn(() => !document.hidden && fetchData(true), REFRESH_INTERVAL);
  onMounted(() => fetchData());
  onDeactivated(() => {
    timer.pause();
    drill.open = false;
  });
  onActivated(() => {
    if (!timer.isActive.value) {
      timer.resume();
      fetchData(true);
    }
  });

  // ================= 明细 =================
  const drill = reactive({
    open: false,
    loading: false,
    byDay: false,
    title: '',
    keyword: '',
    result: '',
    items: [] as DashboardBuild[],
  });

  const drillResults = computed(() => [
    { label: '全部结果', value: '' },
    ...[...new Set(drill.items.map((item) => item.result))].map((value) => ({
      label: getBuildStatus(value).label,
      value,
    })),
  ]);
  const drillItems = computed(() => {
    const keyword = drill.keyword.trim().toLowerCase();
    return drill.items.filter(
      (item) =>
        (!drill.result || item.result === drill.result) &&
        `${item.projectName}/${item.name}`.toLowerCase().includes(keyword),
    );
  });

  let drillId = 0;
  async function openDrill(title: string, byDay: boolean, load: () => Promise<DashboardBuild[]>) {
    const id = ++drillId;
    Object.assign(drill, { open: true, loading: true, byDay, title, keyword: '', result: '', items: [] });
    try {
      const items = await load();
      if (id === drillId) drill.items = items || [];
    } finally {
      if (id === drillId) drill.loading = false;
    }
  }
  const openDay = (date: string) => openDrill(`${date} 的构建`, true, () => getDashboardBuilds(date));
  const openServices = (result: string) =>
    openDrill(`当前状态：${getBuildStatus(result).label}`, false, () => getDashboardServices(result));

  const [registerLogDrawer, { openDrawer: openLogDrawer }] = useDrawer();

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
      return;
    }
    linkTo(
      '/cicd/baseline',
      `?instanceId=${item.instanceId}&name=${encodeURIComponent(item.name)}`,
    )?.();
  }

  // ================= 工单 =================
  const orderDrawerUsed = ref(false);
  const orderDrawerRef = ref<{ openDrawer: (id: number) => void }>();

  async function openOrder(id: number) {
    orderDrawerUsed.value = true;
    await until(orderDrawerRef).toBeTruthy();
    orderDrawerRef.value?.openDrawer(id);
  }

  function goOrders(tab: string) {
    linkTo('/workOrder/search', `?queryModel=${tab}`)?.();
  }
</script>
