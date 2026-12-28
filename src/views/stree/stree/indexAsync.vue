<template>
  <div>
    <PageWrapper title="CMDB 服务树" :content="`当前路径：${thisNodePath}`">
      <Row :gutter="16" type="flex" class="align-stretch">
        <!-- 服务树列表 -->
        <Col :span="isTreeCollapsed ? 0 : 6" v-show="!isTreeCollapsed" class="flex flex-col">
        <div ref="treePanelRef"
          class="bg-white p-4 rounded-md border border-gray-100 dark:border-zinc-800 h-full flex flex-col">
          <div class="flex justify-between items-center mb-4 pb-4 border-b border-gray-100 dark:border-zinc-800">
            <span class="text-base font-medium text-gray-800 dark:text-gray-200">节点树</span>
            <a-button type="primary" size="small" preIcon="ant-design:plus-outlined" @click="addTopNode()"
              v-auth="'POST:/api/stree/createStreeNode'">添加顶级节点</a-button>
          </div>

          <StreeSearch @select="handleLocate" />

          <a-directory-tree :tree-data="treeData" block-node :load-data="onLoadData" @select="onSelect"
            v-if="isShow" v-model:expandedKeys="expandedKeys" v-model:selectedKeys="selectedKeys"
            :field-names="{ title: 'title', key: 'id' }">
            <template #title="{ title, id, isLeaf: leaf }">
              <div class="flex items-center w-full">
                <a-dropdown :trigger="['contextmenu']" :disabled="!nodeActions(leaf).length">
                  <span class="flex-1 min-w-0 select-none truncate" :title="title">{{ title }}</span>
                  <template #overlay>
                    <NodeMenu :items="nodeActions(leaf)" @select="(action) => handleNodeAction(action, id)" />
                  </template>
                </a-dropdown>
                <!-- 阻止冒泡，点按钮不切换节点 -->
                <span v-if="nodeActions(leaf).length" class="node-more" @click.stop @dblclick.stop>
                  <a-dropdown :trigger="['click']">
                    <a-button type="text" size="small" title="更多操作">
                      <Icon icon="ant-design:ellipsis-outlined" />
                    </a-button>
                    <template #overlay>
                      <NodeMenu :items="nodeActions(leaf)" @select="(action) => handleNodeAction(action, id)" />
                    </template>
                  </a-dropdown>
                </span>
              </div>
            </template>
          </a-directory-tree>
          <a-empty v-if="isShow && treeData.length === 0" description="暂无节点数据" class="mt-10" />
        </div>
        </Col>
        <!-- 资源列表 -->
        <Col :span="isTreeCollapsed ? 24 : 18" class="flex flex-col">
        <Card title="服务树和关联资源详情展示" :bordered="false" class="h-full flex flex-col">

          <template #extra>
            <a-button type="link" @click="isTreeCollapsed = !isTreeCollapsed" class="flex items-center gap-1">
              <Icon :icon="isTreeCollapsed ? 'ant-design:menu-unfold-outlined' : 'ant-design:menu-fold-outlined'" />
              {{ isTreeCollapsed ? '展开服务树' : '收起服务树' }}
            </a-button>
          </template>

          <a-tabs v-model:activeKey="activeKey">
            <a-tab-pane key="1">
              <template #tab><span><info-circle-outlined />节点详情</span></template>
              <div class="mt-4" v-if="currentNode.id && activeKey === '1'">
                <div class="flex justify-between items-center mb-4">
                  <span class="text-base font-semibold text-gray-800 dark:text-gray-200">详细信息</span>
                  <div class="flex items-center gap-2">
                    <a-button v-if="!currentNode.isLeaf && hasPermission('POST:/api/stree/createStreeNode')"
                      type="primary" ghost preIcon="ant-design:thunderbolt-outlined" @click="handleOpenInitModal">
                      批量添加叶子节点
                    </a-button>
                    <a-button v-if="hasPermission('POST:/api/stree/updateStreeNode')" type="primary" @click="showNodeModal">修改节点属性</a-button>
                  </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
                  <!-- 左侧：关联资源统计 Card -->
                  <Card title="关联资源统计" size="small" :bordered="true"
                    class="shadow-sm dark:bg-zinc-900/40 flex flex-col h-full">
                    <div class="grid grid-cols-2 gap-4 py-2 flex-1 align-middle">
                      <!-- ECS Card -->
                      <div
                        class="bg-blue-50/50 dark:bg-blue-950/20 p-4 rounded-lg flex flex-col items-center justify-center border border-blue-100 dark:border-blue-900/30">
                        <span
                          class="text-blue-500 dark:text-blue-400 text-xs font-semibold uppercase tracking-wider mb-1">ECS
                          实例</span>
                        <div class="flex items-baseline gap-1 mt-1">
                          <span class="text-2xl font-bold text-blue-600 dark:text-blue-400">{{ currentNode.ecsNum || 0
                          }}</span>
                          <span class="text-xs text-blue-400 dark:text-blue-500">台</span>
                        </div>
                      </div>

                      <!-- ELB Card -->
                      <div
                        class="bg-orange-50/50 dark:bg-orange-950/20 p-4 rounded-lg flex flex-col items-center justify-center border border-orange-100 dark:border-orange-900/30">
                        <span
                          class="text-orange-500 dark:text-orange-400 text-xs font-semibold uppercase tracking-wider mb-1">ELB
                          负载均衡</span>
                        <div class="flex items-baseline gap-1 mt-1">
                          <span class="text-2xl font-bold text-orange-600 dark:text-orange-400">{{ currentNode.elbNum ||
                            0
                          }}</span>
                          <span class="text-xs text-orange-400 dark:text-orange-500">个</span>
                        </div>
                      </div>

                      <!-- RDS Card -->
                      <div
                        class="bg-green-50/50 dark:bg-green-950/20 p-4 rounded-lg flex flex-col items-center justify-center border border-green-100 dark:border-green-900/30">
                        <span
                          class="text-green-500 dark:text-green-400 text-xs font-semibold uppercase tracking-wider mb-1">RDS
                          数据库</span>
                        <div class="flex items-baseline gap-1 mt-1">
                          <span class="text-2xl font-bold text-green-600 dark:text-green-400">{{ currentNode.rdsNum || 0
                          }}</span>
                          <span class="text-xs text-green-400 dark:text-green-500">个</span>
                        </div>
                      </div>

                      <!-- DNS Card -->
                      <div
                        class="bg-cyan-50/50 dark:bg-cyan-950/20 p-4 rounded-lg flex flex-col items-center justify-center border border-cyan-100 dark:border-cyan-900/30">
                        <span
                          class="text-cyan-500 dark:text-cyan-400 text-xs font-semibold uppercase tracking-wider mb-1">DNS
                          域名</span>
                        <div class="flex items-baseline gap-1 mt-1">
                          <span class="text-2xl font-bold text-cyan-600 dark:text-cyan-400">{{ currentNode.dnsNum || 0
                          }}</span>
                          <span class="text-xs text-cyan-400 dark:text-cyan-500">条</span>
                        </div>
                      </div>
                    </div>
                  </Card>

                  <!-- 右侧：基本属性 Card -->
                  <Card title="基本属性" size="small" :bordered="true"
                    class="shadow-sm dark:bg-zinc-900/40 flex flex-col h-full">
                    <div class="flex flex-col gap-3 py-1 flex-1">
                      <div class="flex justify-between items-center border-b border-gray-100 dark:border-zinc-800 pb-2">
                        <span class="text-gray-500 dark:text-gray-400">节点名称:</span>
                        <span class="font-medium text-gray-800 dark:text-gray-200">{{ currentNode.title }}</span>
                      </div>
                      <div class="flex justify-between items-center border-b border-gray-100 dark:border-zinc-800 pb-2">
                        <span class="text-gray-500 dark:text-gray-400">节点等级:</span>
                        <span class="font-medium text-gray-800 dark:text-gray-200">{{ currentNode.level }}</span>
                      </div>
                      <div class="flex justify-between items-center border-b border-gray-100 dark:border-zinc-800 pb-2">
                        <span class="text-gray-500 dark:text-gray-400">运维负责人:</span>
                        <div class="flex flex-wrap gap-1 justify-end">
                          <Tag v-for="(user, index) in currentNode.ops_admin_users" :key="index" color="orange"
                            class="text-sm px-2 py-0.5 m-0">
                            {{ user }}
                          </Tag>
                          <span v-if="!currentNode.ops_admin_users || currentNode.ops_admin_users.length === 0"
                            class="text-gray-400 dark:text-gray-500 text-xs">
                            暂无配置
                          </span>
                        </div>
                      </div>
                      <div class="flex flex-col gap-1">
                        <span class="text-gray-500 dark:text-gray-400">节点描述:</span>
                        <span
                          class="text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-zinc-800/60 p-2 rounded text-xs min-h-[40px] mt-1 whitespace-pre-wrap">
                          {{ currentNode.desc || '暂无描述' }}
                        </span>
                      </div>
                    </div>
                  </Card>
                </div>
                <div class="mt-4" v-if="currentNode.id">
                  <div
                    class="text-base font-semibold text-gray-800 dark:text-gray-200 mb-4 border-l-4 border-blue-500 pl-2">
                    资源分布统计</div>
                  <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <!-- ECS 资源分布 Card -->
                    <Card title="ECS 资源分布" size="small" :bordered="true" class="shadow-sm dark:bg-zinc-900/40">
                      <div class="p-2">
                        <EcsVendorChart :node="currentNode" />
                      </div>
                    </Card>

                    <!-- ELB 资源分布 Card -->
                    <Card title="ELB 资源分布" size="small" :bordered="true" class="shadow-sm dark:bg-zinc-900/40">
                      <div class="p-2">
                        <ElbVendorChart :node="currentNode" />
                      </div>
                    </Card>

                    <!-- RDS 资源分布 Card -->
                    <Card title="RDS 资源分布" size="small" :bordered="true" class="shadow-sm dark:bg-zinc-900/40">
                      <div class="p-2">
                        <RdsVendorChart :node="currentNode" />
                      </div>
                    </Card>

                    <!-- DNS 资源分布 Card -->
                    <Card title="DNS 资源分布" size="small" :bordered="true" class="shadow-sm dark:bg-zinc-900/40">
                      <div class="p-2">
                        <DnsVendorChart :node="currentNode" />
                      </div>
                    </Card>
                  </div>
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane key="2">
              <template #tab>
                <span>
                  <cloud-server-outlined /> ECS列表
                  <Tag v-if="currentNode.ecsNum" color="blue"
                    class="ml-1 px-1.5 py-0 text-xs font-semibold leading-tight rounded-full">
                    {{ currentNode.ecsNum }}
                  </Tag>
                </span>
              </template>
              <div class="p-4 overflow-hidden">
                <!-- 顶部操作栏 -->
                <div class="flex justify-between items-center mb-4 pb-3 border-b border-gray-100 dark:border-zinc-800">
                  <a-space v-if="isLeaf">
                    <a-button type="primary" preIcon="ant-design:link-outlined" @click="showEcsBindTranfer"
                      v-auth="'POST:/api/stree/bindEcsToStreeNode'">
                      关联 ECS 资源
                    </a-button>
                  </a-space>
                  <div v-else class="text-gray-400 flex items-center text-sm flex-wrap gap-2">
                    <span class="flex items-center"><info-circle-outlined
                        class="mr-1.5 text-amber-500" />请在左侧服务树中选择【叶子节点】进行资产管理</span>
                    <a-button v-if="hasPermission('POST:/api/stree/createStreeNode')" type="link" size="small"
                      class="flex items-center text-blue-500 p-0 h-auto" @click="handleOpenInitModal">
                      <Icon icon="ant-design:thunderbolt-outlined" class="mr-1" />一键为此项目初始化标准组件节点
                    </a-button>
                  </div>

                  <div class="flex items-center gap-3">
                    <span v-if="isLeaf" class="text-xs text-gray-500 dark:text-gray-400">
                      当前节点已绑定 <strong class="text-blue-600 dark:text-blue-400 text-sm font-semibold">{{ currentNode.ecsNum
                        || 0
                      }}</strong> 台主机
                    </span>
                    <a-button v-if="canManageSelfHosts" @click="openSelfHostModal(true, isLeaf ? { ...currentNode } : {})">
                      自建机管理
                    </a-button>
                  </div>
                </div>

                <!-- 弹窗：关联绑定 ECS 资源 (表格多选，告别右箭头) -->
                <EcsBindModal @register="registerEcsBindModal" @success="handleEcsBindSuccess" />
                <SelfHostModal @register="registerSelfHostModal" @success="handleEcsBindSuccess" />

                <!-- 表格主体全高展示 -->
                <div v-if="currentNode.id && activeKey === '2'">
                  <EcsTable :nodeId="currentNode.id" :refreshKey="ecsTableRefreshKey"
                    :selectable="isLeaf && hasPermission('POST:/api/stree/unBindEcsToStreeNode')"
                    v-model:locateKeyword="locateKeyword" @unbound="handleEcsBindSuccess" />
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane key="3">
              <template #tab>
                <span>
                  <database-outlined /> ELB列表
                  <Tag v-if="currentNode.elbNum" color="orange"
                    class="ml-1 px-1.5 py-0 text-xs font-semibold leading-tight rounded-full">
                    {{ currentNode.elbNum }}
                  </Tag>
                </span>
              </template>
              <div class="p-4 overflow-hidden">
                <!-- 顶部操作栏 -->
                <div class="flex justify-between items-center mb-4 pb-3 border-b border-gray-100 dark:border-zinc-800">
                  <a-space v-if="isLeaf">
                    <a-button type="primary" preIcon="ant-design:link-outlined" @click="showElbBindTranfer"
                      v-auth="'POST:/api/stree/bindElbToStreeNode'">
                      关联 ELB 资源
                    </a-button>
                  </a-space>
                  <div v-else class="text-gray-400 flex items-center text-sm">
                    <info-circle-outlined class="mr-1.5 text-amber-500" />请在左侧服务树中选择【叶子节点】进行资产管理
                  </div>

                  <div v-if="isLeaf" class="text-xs text-gray-500 dark:text-gray-400">
                    当前节点已绑定 <strong class="text-orange-600 dark:text-orange-400 text-sm font-semibold">{{
                      currentNode.elbNum ||
                      0 }}</strong> 个负载均衡
                  </div>
                </div>

                <!-- 弹窗：关联绑定 ELB 资源 (表格多选，告别右箭头) -->
                <ElbBindModal @register="registerElbBindModal" @success="handleElbBindSuccess" />

                <!-- 表格主体全高展示 -->
                <div v-if="currentNode.id && activeKey === '3'">
                  <ElbTable :nodeId="currentNode.id" :refreshKey="elbTableRefreshKey"
                    :selectable="isLeaf && hasPermission('POST:/api/stree/unBindElbToStreeNode')"
                    v-model:locateKeyword="locateKeyword" @unbound="handleElbBindSuccess" />
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane key="4">
              <template #tab>
                <span>
                  <global-outlined /> DNS列表
                  <Tag v-if="currentNode.dnsNum" color="cyan"
                    class="ml-1 px-1.5 py-0 text-xs font-semibold leading-tight rounded-full">
                    {{ currentNode.dnsNum }}
                  </Tag>
                </span>
              </template>
              <div class="p-4 overflow-hidden">
                <!-- 顶部操作栏 -->
                <div class="flex justify-between items-center mb-4 pb-3 border-b border-gray-100 dark:border-zinc-800">
                  <a-space v-if="isLeaf">
                    <a-button type="primary" preIcon="ant-design:link-outlined" @click="showDnsBindTranfer"
                      v-auth="'POST:/api/stree/bindDnsToStreeNode'">
                      关联 DNS 资源
                    </a-button>
                  </a-space>
                  <div v-else class="text-gray-400 flex items-center text-sm">
                    <info-circle-outlined class="mr-1.5 text-amber-500" />请在左侧服务树中选择【叶子节点】进行资产管理
                  </div>

                  <div v-if="isLeaf" class="text-xs text-gray-500 dark:text-gray-400">
                    <template v-if="currentNode.bind_dnss?.length">
                      当前节点已绑定 <strong class="text-cyan-600 dark:text-cyan-400 text-sm font-semibold">{{
                        currentNode.bind_dnss.length }}</strong> 条域名记录
                    </template>
                    <template v-else>
                      没有手动绑定域名，通过 ECS/ELB 自动关联了 <strong
                        class="text-cyan-600 dark:text-cyan-400 text-sm font-semibold">{{ currentNode.dnsNum || 0
                        }}</strong> 条
                    </template>
                  </div>
                </div>

                <!-- 弹窗：关联绑定 DNS 资源 (表格多选，告别右箭头) -->
                <DnsBindModal @register="registerDnsBindModal" @success="handleDnsBindSuccess" />

                <!-- 表格主体全高展示 -->
                <div v-if="currentNode.id && activeKey === '4'">
                  <DnsTable :nodeId="currentNode.id" :refreshKey="dnsTableRefreshKey"
                    :selectable="isLeaf && hasPermission('POST:/api/stree/unBindDnsToStreeNode') && !!currentNode.bind_dnss?.length"
                    v-model:locateKeyword="locateKeyword" @unbound="handleDnsBindSuccess" />
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane key="5">
              <template #tab>
                <span>
                  <database-outlined /> RDS列表
                  <Tag v-if="currentNode.rdsNum" color="green"
                    class="ml-1 px-1.5 py-0 text-xs font-semibold leading-tight rounded-full">
                    {{ currentNode.rdsNum }}
                  </Tag>
                </span>
              </template>
              <div class="p-4 overflow-hidden">
                <!-- 顶部操作栏 -->
                <div class="flex justify-between items-center mb-4 pb-3 border-b border-gray-100 dark:border-zinc-800">
                  <a-space v-if="isLeaf">
                    <a-button type="primary" preIcon="ant-design:link-outlined" @click="showRdsBindTranfer"
                      v-auth="'POST:/api/stree/bindRdsToStreeNode'">
                      关联 RDS 资源
                    </a-button>
                  </a-space>
                  <div v-else class="text-gray-400 flex items-center text-sm">
                    <info-circle-outlined class="mr-1.5 text-amber-500" />请在左侧服务树中选择【叶子节点】进行资产管理
                  </div>

                  <div v-if="isLeaf" class="text-xs text-gray-500 dark:text-gray-400">
                    当前节点已绑定 <strong class="text-green-600 dark:text-green-400 text-sm font-semibold">{{
                      currentNode.rdsNum || 0
                      }}</strong> 个数据库实例
                  </div>
                </div>

                <!-- 弹窗：关联绑定 RDS 资源 (表格多选，告别右箭头) -->
                <RdsBindModal @register="registerRdsBindModal" @success="handleRdsBindSuccess" />

                <!-- 表格主体全高展示 -->
                <div v-if="currentNode.id && activeKey === '5'">
                  <RdsTable :nodeId="currentNode.id" :refreshKey="rdsTableRefreshKey"
                    :selectable="isLeaf && hasPermission('POST:/api/stree/unBindRdsToStreeNode')"
                    v-model:locateKeyword="locateKeyword" @unbound="handleRdsBindSuccess" />
                </div>
              </div>
            </a-tab-pane>

          </a-tabs>
        </Card>
        </Col>
      </Row>
    </PageWrapper>
    <TreeNodeModal @register="registerModal" @success="handlerSuccess" />
    <StreeDrawer @register="registerDrawer" @success="handlerSuccess" />
    <InitStandardNodesModal @register="registerInitModal" @success="handleInitSuccess" />
  </div>
</template>

<script lang="ts">
import { defineComponent, h, ref, computed, nextTick, onMounted, onActivated } from 'vue';
import { PageWrapper } from '@/components/Page';
import { Row, Col, Tree, Dropdown, Menu, Space, Empty, Tabs, Card, Descriptions, Tag, Transfer, Divider, Radio, Select } from 'ant-design-vue';
import { CloudServerOutlined, DatabaseOutlined, InfoCircleOutlined, GlobalOutlined } from '@ant-design/icons-vue';
import Icon from '@/components/Icon/Icon.vue';
import { usePermission } from '@/hooks/web/usePermission';
import {
  deleteStreeNode, getTopStreeNodes, getChildrenStreeNodes
} from '@/api/demo/system';
import type { TreeItem } from '@/components/Tree';
import StreeDrawer from './StreeDrawer.vue';
import { useDrawer } from '@/components/Drawer';
import { useMessage } from '@/hooks/web/useMessage';
import TreeNodeModal from './TreeNodeModal.vue';
import EcsVendorChart from './EcsVendorChart.vue';
import ElbVendorChart from './ElbVendorChart.vue';
import DnsVendorChart from './DnsVendorChart.vue';
import RdsVendorChart from './RdsVendorChart.vue';
import { BasicModal, useModal } from '@/components/Modal';
import EcsTable from './EcsTable.vue';
import ElbTable from './ElbTable.vue';
import DnsTable from './DnsTable.vue';
import RdsTable from './RdsTable.vue';
import NodeMenu from './NodeMenu.vue';
import StreeSearch from './StreeSearch.vue';
import InitStandardNodesModal from './InitStandardNodesModal.vue';
import EcsBindModal from './EcsBindModal.vue';
import SelfHostModal from './SelfHostModal.vue';
import { SELF_HOST_PERMS } from './stree.data';
import ElbBindModal from './ElbBindModal.vue';
import RdsBindModal from './RdsBindModal.vue';
import DnsBindModal from './DnsBindModal.vue';

// 搜索框选中的结果。tab 和 keyword 只有资源才有
interface LocateTarget {
  nodeId: number;
  ancestors: number[];
  tab?: string;
  keyword?: string;
}

export default defineComponent({
  name: 'DemoTree',
  components: {
    ADirectoryTree: Tree.DirectoryTree, ADropdown: Dropdown, Col, Row,
    AMenu: Menu, AMenuItem: Menu.Item, AEmpty: Empty, ATabs: Tabs, ATabPane: Tabs.TabPane,
    Card, ADescriptions: Descriptions, ADescriptionsItem: Descriptions.Item, Tag, ATag: Tag,
    ATransfer: Transfer, ADivider: Divider, ASpace: Space, BasicModal, PageWrapper,
    ARadioGroup: Radio.Group, ARadioButton: Radio.Button, ASelect: Select, ASelectOption: Select.Option,
    Icon, Space, StreeDrawer, DatabaseOutlined, CloudServerOutlined, InfoCircleOutlined, GlobalOutlined,
    TreeNodeModal, EcsTable, ElbTable, DnsTable, RdsTable, EcsVendorChart, ElbVendorChart, DnsVendorChart, RdsVendorChart,
    InitStandardNodesModal, EcsBindModal,
    ElbBindModal, RdsBindModal, DnsBindModal, NodeMenu, StreeSearch, SelfHostModal
  },
  setup() {
    const isTreeCollapsed = ref(false);
    const { hasPermission } = usePermission();
    const ecsTableRefreshKey = ref(0);
    const elbTableRefreshKey = ref(0);
    const rdsTableRefreshKey = ref(0);
    const dnsTableRefreshKey = ref(0);

    // ================== 基础状态 ==================
    const activeKey = ref('1');
    const locateKeyword = ref('');
    const treePanelRef = ref<HTMLElement>();
    const isShow = ref(false);
    const treeData = ref<TreeItem[]>([]);
    const expandedKeys = ref<any[]>([]);
    const selectedKeys = ref<any[]>([]);
    const [registerModal, { openModal }] = useModal();
    const [registerInitModal, { openModal: openInitModal }] = useModal();
    const [registerDrawer, { openDrawer }] = useDrawer();
    const { createMessage, createConfirm } = useMessage();
    const currentNode = ref<any>({});
    const thisNodePath = ref<string>('请选择一个节点');

    const isCurrentNodeLeaf = computed(() => { return currentNode.value && currentNode.value.isLeaf === true; });
    const showNodeModal = () => { if (!currentNode.value.id) return createMessage.warning('请先选择一个节点'); openModal(true, { ...currentNode.value }); };
    const filterOption = (inputValue: string, option: any) => option.title.indexOf(inputValue) > -1;




    // ECS
    const [registerEcsBindModal, { openModal: openEcsBindModal }] = useModal();
    const [registerSelfHostModal, { openModal: openSelfHostModal }] = useModal();
    const canManageSelfHosts = Object.values(SELF_HOST_PERMS).some((code) => hasPermission(code));
    const showEcsBindTranfer = () => {
      (document.activeElement as HTMLElement)?.blur();
      if (!currentNode.value.id) return createMessage.warning('请选择节点');
      openEcsBindModal(true, currentNode.value);
    };
    const handleEcsBindSuccess = () => {
      refreshCurrentNode();
      ecsTableRefreshKey.value++;
    };

    // ELB
    const [registerElbBindModal, { openModal: openElbBindModal }] = useModal();
    const showElbBindTranfer = () => {
      (document.activeElement as HTMLElement)?.blur();
      if (!currentNode.value.id) return createMessage.warning('请选择节点');
      openElbBindModal(true, currentNode.value);
    };
    const handleElbBindSuccess = () => {
      refreshCurrentNode();
      elbTableRefreshKey.value++;
    };


    // 🌟 ================== 新增 RDS 交互逻辑 ==================
    const [registerRdsBindModal, { openModal: openRdsBindModal }] = useModal();
    const showRdsBindTranfer = () => {
      (document.activeElement as HTMLElement)?.blur();
      if (!currentNode.value.id) return createMessage.warning('请选择节点');
      openRdsBindModal(true, currentNode.value);
    };
    const handleRdsBindSuccess = () => {
      refreshCurrentNode();
      rdsTableRefreshKey.value++;
    };


    // 🌟 ================== 新增 DNS 交互逻辑 ==================
    const [registerDnsBindModal, { openModal: openDnsBindModal }] = useModal();
    const showDnsBindTranfer = () => {
      (document.activeElement as HTMLElement)?.blur();
      if (!currentNode.value.id) return createMessage.warning('请选择节点');
      openDnsBindModal(true, currentNode.value);
    };
    const handleDnsBindSuccess = () => {
      refreshCurrentNode();
      dnsTableRefreshKey.value++;
    };

    // ================== 树节点控制逻辑 ==================
    const updateNodeInTree = (list: any[], targetId: number, newData: any) => {
      for (const node of list) {
        if (node.id === targetId) { Object.assign(node, newData); return true; }
        if (node.children && node.children.length > 0) if (updateNodeInTree(node.children, targetId, newData)) return true;
      }
      return false;
    };

    // 从接口取节点的最新数据
    const fetchNode = async (id: number, pid?: number) => {
      const list = (pid ? await getChildrenStreeNodes(pid) : await getTopStreeNodes()) || [];
      return list.find((item: any) => item.id === id);
    };

    const refreshCurrentNode = async () => {
      if (!currentNode.value.id) return;
      const nodeId = currentNode.value.id;
      const updatedNode = await fetchNode(nodeId, currentNode.value.pId);
      if (currentNode.value.id !== nodeId) return; // 等待期间切换了节点

      if (updatedNode) {
        // 全部解绑后接口不返回这些字段，要主动清掉旧值
        for (const field of ['bind_ecss', 'bind_elbs', 'bind_rdss', 'bind_dnss']) updatedNode[field] ||= [];
        // 接口不返回下级节点，保留已经加载的
        updatedNode.children = findNode(treeData.value, updatedNode.id)?.children;
        Object.assign(currentNode.value, updatedNode);
        thisNodePath.value = updatedNode.nodePath || updatedNode.title;
        updateNodeInTree(treeData.value, updatedNode.id, updatedNode);
      }
    };

    const loadFirstNodeAndExpand = async (nodes: any[]) => {
      if (Array.isArray(nodes) && nodes.length > 0) {
        const firstNode = nodes[0];
        if (!firstNode.isLeaf && (!firstNode.children || firstNode.children.length === 0)) {
          try {
            const childRes = await getChildrenStreeNodes(firstNode.id);
            firstNode.children = Array.isArray(childRes) ? childRes : (childRes?.data || []);
          } catch (e) {
            console.error('加载子节点失败', e);
          }
        }
        if (!expandedKeys.value.includes(firstNode.id)) {
          expandedKeys.value = [...expandedKeys.value, firstNode.id];
        }
        if (!currentNode.value.id) {
          selectedKeys.value = [firstNode.id];
          currentNode.value = firstNode;
          thisNodePath.value = firstNode.nodePath || firstNode.title;
        }
      }
    };

    // 重新加载之前展开的节点，返回仍然存在的节点 ID
    const loadExpanded = async (nodes: any[], expanded: Set<any>): Promise<any[]> => {
      const loaded = await Promise.all(
        nodes
          .filter((node) => !node.isLeaf && expanded.has(node.id))
          .map(async (node) => {
            try {
              node.children = (await getChildrenStreeNodes(node.id)) || [];
            } catch (e) {
              console.error('加载子节点失败', e);
              return [];
            }
            return [node.id, ...(await loadExpanded(node.children, expanded))];
          }),
      );
      return loaded.flat();
    };

    // 刷新整棵树，保持原来的展开和选中状态。expandIds 是要额外展开的节点，target 是要选中的节点
    async function reload(expandIds: number[] = [], target?: LocateTarget) {
      try {
        const res = await getTopStreeNodes();
        const nodes = Array.isArray(res) ? res : (res?.data || []);
        const expanded = new Set([...expandedKeys.value, ...expandIds]);
        if (expanded.size > 0) {
          expandedKeys.value = await loadExpanded(nodes, expanded);
        }
        const current = findNode(nodes, target?.nodeId ?? currentNode.value.id);
        if (target && !current) {
          createMessage.warning('没有找到该节点，可能已被删除');
        } else if (target) {
          // 和当前节点一起更新，列表只请求一次
          activeKey.value = target.tab || '1';
          locateKeyword.value = target.keyword || '';
        }
        if (current) {
          currentNode.value = current;
          selectedKeys.value = [current.id];
          thisNodePath.value = current.nodePath || current.title;
        } else if (!currentNode.value.id) {
          await loadFirstNodeAndExpand(nodes);
        }
        isShow.value = false;
        treeData.value = nodes;
        await nextTick();
        isShow.value = true;
        // 当前节点的上级已折叠，不在树里，单独刷新详情
        if (currentNode.value.id && !findNode(nodes, currentNode.value.id)) await refreshCurrentNode();
      } catch (error) {
        createMessage.error('获取服务树数据失败');
      }
    }

    // 在树里展开并选中搜索结果，资源还要在对应的列表里筛出来
    async function handleLocate(target: LocateTarget) {
      await reload(target.ancestors, target);
      await nextTick();
      treePanelRef.value?.querySelector('.ant-tree-treenode-selected')?.scrollIntoView({ block: 'nearest' });
    }

    async function addTopNode(): Promise<void> { openDrawer(true, { level: 1, pid: 0 }); };

    onMounted(() => {
      reload();
    });

    onActivated(() => {
      if (treeData.value.length === 0) {
        reload();
      }
    });

    // 新增或编辑成功后刷新，新增时展开父节点
    async function handlerSuccess(data?: any) {
      await reload(data?.parentId ? [data.parentId] : []);
    }

    const onSelect = (keys: any[], info: any) => {
      selectedKeys.value = keys;
      if (keys.length > 0) {
        const nodeData = info.node.dataRef;
        thisNodePath.value = nodeData.nodePath || nodeData.title;
        currentNode.value = nodeData;
      } else {
        thisNodePath.value = '请选择一个节点'; currentNode.value = {};
      }

    };

    const onLoadData = (treeNode: any) => {
      return new Promise<void>((resolve) => {
        if (treeNode.dataRef.children) return resolve();
        getChildrenStreeNodes(treeNode.dataRef.id).then((res) => {
          treeNode.dataRef.children = res; treeData.value = [...treeData.value]; resolve();
        }).catch(() => resolve());
      });
    };

    const findNode = (nodes: any[], id: number): any => {
      for (const node of nodes || []) {
        const found = node.id === id ? node : findNode(node.children, id);
        if (found) return found;
      }
    };

    // 节点菜单，右键和「更多操作」按钮共用
    const nodeActions = (isLeaf: boolean) => {
      const canCreate = !isLeaf && hasPermission('POST:/api/stree/createStreeNode');
      return [
        { key: 'add', label: '新增节点', icon: 'ant-design:plus-outlined', color: 'var(--success-color)', show: canCreate },
        { key: 'init', label: '批量添加叶子节点', icon: 'ant-design:thunderbolt-outlined', color: 'var(--primary-color)', show: canCreate },
        { key: 'edit', label: '编辑节点', icon: 'clarity:note-edit-line', color: 'var(--warning-color)', show: hasPermission('POST:/api/stree/updateStreeNode') },
        { key: 'delete', label: '删除节点', icon: 'ant-design:delete-outlined', color: 'var(--error-color)', show: hasPermission('DELETE:/api/stree/deleteStreeNode/:id') },
      ].filter((action) => action.show);
    };

    const handleNodeAction = (action: string, id: number) => {
      // 要用完整数据，否则编辑保存时会清空负责人和描述
      const node = findNode(treeData.value, id);
      if (!node) return;
      if (action === 'add') openDrawer(true, { level: node.level + 1, pid: id, title: node.title });
      if (action === 'edit') openModal(true, { ...node });
      if (action === 'init') {
        openInitModal(true, { id, title: node.title, level: node.level, ops_admin_users: node.ops_admin_users || [] });
      }
      if (action === 'delete') handleDeleteNode(node);
    };

    const handleDeleteNode = async (node: any) => {
      // 树里的数据可能是旧的，删除前重新取一次
      const [fresh, children] = await Promise.all([fetchNode(node.id, node.pId), getChildrenStreeNodes(node.id)]);
      if (!fresh) {
        createMessage.warning('该节点已被删除');
        reload();
        return;
      }
      if (children?.length) {
        createMessage.warning(`「${node.title}」下还有 ${children.length} 个子节点，请先删除子节点`);
        return;
      }
      const bound = [
        [fresh.bind_ecss, '台 ECS'],
        [fresh.bind_elbs, '个 ELB'],
        [fresh.bind_rdss, '个 RDS'],
        [fresh.bind_dnss, '条域名'],
      ]
        .filter(([list]) => list?.length)
        .map(([list, unit]) => `${list.length} ${unit}`);
      createConfirm({
        iconType: 'warning',
        title: `删除节点「${node.title}」`,
        content: h('div', [
          h('div', bound.length ? `将解除绑定：${bound.join('、')}。资源本身不会删除。` : '该节点没有绑定资源。'),
          h('div', '节点删除后无法恢复。'),
        ]),
        okText: '删除',
        okButtonProps: { danger: true },
        onOk: async () => {
          await deleteStreeNode(node.id);
          createMessage.success('删除成功');
          if (currentNode.value.id === node.id) { currentNode.value = {}; thisNodePath.value = '请选择一个节点'; }
          reload();
        },
      });
    };

    const handleOpenInitModal = () => {
      if (!currentNode.value.id) return createMessage.warning('请先在左侧选择一个项目节点');
      if (currentNode.value.isLeaf) return createMessage.warning('当前节点为叶子节点，只能在非叶子节点(如项目/服务组)上批量初始化');
      openInitModal(true, {
        id: currentNode.value.id,
        title: currentNode.value.title,
        level: currentNode.value.level,
        ops_admin_users: currentNode.value.ops_admin_users || []
      });
    };

    const handleInitSuccess = ({ parentId }: any) => reload([parentId]);

    return {
      isShow, treeData, treePanelRef, locateKeyword, handleLocate, nodeActions, handleNodeAction, expandedKeys, selectedKeys, registerDrawer, addTopNode, handlerSuccess, reload, onLoadData, onSelect, thisNodePath, currentNode, activeKey, registerModal, showNodeModal, filterOption, isLeaf: isCurrentNodeLeaf, isTreeCollapsed,
      registerInitModal, handleOpenInitModal, handleInitSuccess,

      // ECS
      registerEcsBindModal, handleEcsBindSuccess,
      registerSelfHostModal, openSelfHostModal, canManageSelfHosts,
      showEcsBindTranfer, ecsTableRefreshKey,

      // ELB
      registerElbBindModal, handleElbBindSuccess,
      showElbBindTranfer, elbTableRefreshKey,

      // 🌟 RDS
      registerRdsBindModal, handleRdsBindSuccess,
      showRdsBindTranfer, rdsTableRefreshKey,

      // 🌟 DNS
      registerDnsBindModal, handleDnsBindSuccess,
      showDnsBindTranfer, dnsTableRefreshKey,

      hasPermission
    };
  },
});
</script>

<style scoped>
:deep(.ant-tree-switcher),
:deep(.ant-tree-node-content-wrapper) {
  line-height: 38px !important;
  min-height: 38px !important;
}

:deep(.ant-tree-node-content-wrapper) {
  display: inline-flex !important;
  align-items: center;
  width: calc(100% - 24px) !important;
}

:deep(.ant-tree-title) {
  flex: 1;
  width: 0;
}

.node-more {
  opacity: 0;
}

/* 鼠标移到节点上、键盘聚焦或菜单打开时显示 */
:deep(.ant-tree-treenode:hover) .node-more,
.node-more:focus-within,
.node-more:has(.ant-dropdown-open) {
  opacity: 1;
}

:deep(.dns-transfer .ant-transfer-list-content-item) {
  height: auto !important;
  min-height: 46px !important;
  padding: 6px 12px !important;
  border-bottom: 1px dashed rgba(128, 128, 128, 0.12);
  transition: all 0.2s ease;
}

:deep(.dns-transfer .ant-transfer-list-content-item:hover) {
  background-color: var(--primary-soft) !important;
}

:deep(.dns-transfer .ant-transfer-list-content-item-text) {
  overflow: hidden;
  width: 100%;
}

:deep(.ant-btn-dangerous:focus),
:deep(.ant-btn-dangerous:focus-visible) {
  border-color: var(--error-color) !important;
  color: var(--error-color) !important;
}
</style>