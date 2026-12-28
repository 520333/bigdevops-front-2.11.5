<template>
  <BasicModal
    v-bind="$attrs"
    @register="registerModal"
    title="自建机管理"
    :width="1100"
    :footer="null"
    :destroyOnClose="true"
  >
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <a-button v-if="canCreate" type="primary" @click="openForm()">录入</a-button>
      <ImpExcel v-if="canCreate" @success="handleImport" @error="handleImportError">
        <a-button :loading="importing">批量导入</a-button>
      </ImpExcel>
      <a-button v-if="canCreate" type="link" @click="downloadTemplate">下载导入模板</a-button>
      <a-button v-if="canDelete" danger :disabled="!selectedKeys.length" @click="handleDelete">
        下架所选{{ selectedKeys.length ? ` (${selectedKeys.length})` : '' }}
      </a-button>
      <Input.Search
        v-model:value="keyword"
        placeholder="搜索 名称 / IP / SN"
        allow-clear
        class="ml-auto"
        style="width: 260px"
      />
    </div>
    <div class="mb-3 text-xs text-gray-500">
      {{
        node.id
          ? `新录入的机器会绑定到当前节点「${node.nodePath || node.title}」。`
          : '当前没有选中叶子节点，新录入的机器不绑定节点，之后可以在叶子节点里关联。'
      }}装上 Agent 后会按内网 IP 自动认领，配置改由 Agent 更新。
    </div>

    <Table
      :columns="columns"
      :data-source="filtered"
      :loading="loading"
      :row-selection="canDelete ? rowSelection : undefined"
      :pagination="{ pageSize: 10, showTotal: (total) => `共 ${total} 台` }"
      :scroll="{ y: 400 }"
      row-key="id"
      size="middle"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'name'">
          <div>{{ record.title || record.HostName || '-' }}</div>
          <div class="text-xs text-gray-400 truncate" :title="record.InstanceId">
            {{ isManualId(record) ? record.Description : record.InstanceId }}
          </div>
        </template>
        <template v-else-if="column.key === 'ip'">
          <component :is="() => renderIps(record.PrivateIpAddress)" />
        </template>
        <template v-else-if="column.key === 'spec'">
          {{ record.Cpu || '-' }} 核 /
          {{ record.Memory ? Math.round(record.Memory / 1024) : '-' }} GB
        </template>
        <template v-else-if="column.key === 'status'">
          <Tag :color="ecsStatus(record).color">{{ ecsStatus(record).label }}</Tag>
        </template>
        <template v-else-if="column.key === 'nodes'">
          <BoundNodes :nodes="record.bind_nodes" :paths="nodePaths" :currentId="node.id" />
        </template>
        <template v-else-if="column.key === 'action'">
          <Tooltip :title="record.lastHeartbeatTime ? '由 Agent 上报维护，不能手动修改' : ''">
            <a-button
              type="link"
              size="small"
              :disabled="!!record.lastHeartbeatTime"
              @click="openForm(record)"
            >
              编辑
            </a-button>
          </Tooltip>
        </template>
      </template>
    </Table>

    <Modal
      v-model:open="formOpen"
      :title="form.id ? '编辑自建机' : '录入自建机'"
      :confirm-loading="saving"
      :mask-closable="false"
      ok-text="保存"
      @ok="handleSave"
    >
      <Form ref="formRef" :model="form" :label-col="{ span: 5 }" class="pt-4 pr-4">
        <Form.Item
          v-for="field in FIELDS"
          :key="field.key"
          :name="field.key"
          :label="field.label"
          :rules="field.required ? [{ required: true, message: `请填写${field.label}` }] : []"
        >
          <InputNumber
            v-if="field.number"
            v-model:value="form[field.key]"
            :min="0"
            :precision="0"
            class="w-full"
          />
          <Select
            v-else-if="field.key === 'env'"
            v-model:value="form.env"
            :options="ENVS"
            allow-clear
          />
          <Input
            v-else
            v-model:value="form[field.key]"
            :placeholder="field.placeholder"
            :maxlength="field.ips ? undefined : 100"
          />
        </Form.Item>
      </Form>
    </Modal>
  </BasicModal>
</template>

<script lang="ts" setup>
  import { computed, h, ref } from 'vue';
  import { Form, Input, InputNumber, Modal, Select, Table, Tag, Tooltip } from 'ant-design-vue';
  import { BasicModal, useModalInner } from '@/components/Modal';
  import { ImpExcel, jsonToSheetXlsx, type ExcelData } from '@/components/Excel';
  import {
    createSelfHosts,
    deleteSelfHosts,
    getResourceEcsUnbindList,
    getStreeNodeSelect,
    updateSelfHost,
  } from '@/api/demo/system';
  import { useMessage } from '@/hooks/web/useMessage';
  import { usePermission } from '@/hooks/web/usePermission';
  import BoundNodes from './BoundNodes.vue';
  import { ecsStatus, renderIps } from './resourceRender';
  import { SELF_HOST_PERMS } from './stree.data';

  const emit = defineEmits(['success', 'register']);
  const { createMessage, createConfirm } = useMessage();
  const { hasPermission } = usePermission();
  const canCreate = hasPermission(SELF_HOST_PERMS.create);
  const canUpdate = hasPermission(SELF_HOST_PERMS.update);
  const canDelete = hasPermission(SELF_HOST_PERMS.delete);

  interface Field {
    key: string;
    label: string;
    required?: boolean;
    number?: boolean;
    ips?: boolean;
    placeholder?: string;
    example: string | number;
  }
  // 表单和导入模板共用，label 就是模板的表头
  const FIELDS: Field[] = [
    { key: 'name', label: '名称', required: true, example: 'db-master-01' },
    {
      key: 'privateIps',
      label: '内网IP',
      required: true,
      ips: true,
      placeholder: '多个用逗号分隔',
      example: '10.0.0.11, 10.0.0.12',
    },
    { key: 'publicIps', label: '公网IP', ips: true, placeholder: '多个用逗号分隔', example: '' },
    { key: 'hostName', label: '主机名', example: 'db-master-01' },
    { key: 'sn', label: 'SN', placeholder: '设备序列号，可不填', example: '' },
    { key: 'cpu', label: 'CPU(核)', number: true, example: 16 },
    { key: 'memoryGb', label: '内存(GB)', number: true, example: 64 },
    { key: 'diskGb', label: '磁盘(GB)', number: true, example: 1000 },
    { key: 'osName', label: '操作系统', example: 'Ubuntu 22.04' },
    { key: 'zone', label: '机房', example: '上海 A 机房' },
    { key: 'env', label: '环境', example: 'prod' },
    { key: 'description', label: '说明', example: '' },
  ];
  const ENVS = [
    { label: '开发 dev', value: 'dev' },
    { label: '测试 test', value: 'test' },
    { label: '预发 stage', value: 'stage' },
    { label: '压测 press', value: 'press' },
    { label: '生产 prod', value: 'prod' },
  ];

  const node = ref<any>({});
  const list = ref<any[]>([]);
  const nodePaths = ref<Record<number, string>>({});
  const loading = ref(false);
  const importing = ref(false);
  const saving = ref(false);
  const keyword = ref('');
  const selectedKeys = ref<number[]>([]);
  const formOpen = ref(false);
  const formRef = ref();
  const form = ref<Recordable>({});

  const columns = [
    { title: '名称', key: 'name', width: 200 },
    { title: '内网 IP', key: 'ip', width: 170 },
    { title: '配置', key: 'spec', width: 130 },
    { title: '机房', dataIndex: 'ZoneId', width: 120, ellipsis: true },
    { title: '状态', key: 'status', width: 110 },
    { title: '已绑定节点', key: 'nodes', width: 200 },
    ...(canUpdate ? [{ title: '操作', key: 'action', width: 80 }] : []),
  ];

  const isManualId = (record: any) => (record.InstanceId || '').startsWith('manual-');
  const isOnline = (record: any) => record.Status === 'Running';

  const filtered = computed(() => {
    const kw = keyword.value.trim().toLowerCase();
    if (!kw) return list.value;
    return list.value.filter((item) =>
      [item.title, item.HostName, item.InstanceId, ...(item.PrivateIpAddress || [])].some((v) =>
        (v || '').toLowerCase().includes(kw),
      ),
    );
  });

  const rowSelection = computed(() => ({
    selectedRowKeys: selectedKeys.value,
    preserveSelectedRowKeys: true,
    onChange: (keys: any[]) => (selectedKeys.value = keys),
    // Agent 还在上报的机器下架后会重新出现
    getCheckboxProps: (record: any) => ({
      disabled: isOnline(record),
      title: isOnline(record) ? '请先停掉 Agent' : '',
    }),
  }));

  // data 是当前叶子节点，没有选中叶子节点时为空
  const [registerModal] = useModalInner((data) => {
    node.value = data?.id ? data : {};
    keyword.value = '';
    selectedKeys.value = [];
    load();
    getStreeNodeSelect()
      .then((nodes) => {
        nodePaths.value = Object.fromEntries((nodes || []).map((n) => [n.id, n.nodePath]));
      })
      .catch((e) => console.error('获取节点路径失败', e));
  });

  async function load() {
    loading.value = true;
    try {
      const all: any[] = (await getResourceEcsUnbindList()) || [];
      list.value = all.filter((item) => item.Vendor === 'self');
    } catch (e) {
      console.error('获取自建机失败', e);
    } finally {
      loading.value = false;
    }
  }

  function handleChanged() {
    load();
    emit('success');
  }

  const diskGb = (disks?: string[]) =>
    (disks || []).reduce((sum, disk) => sum + Number(disk.match(/\((\d+)G/)?.[1] || 0), 0);

  function openForm(record?: any) {
    form.value = record
      ? {
          id: record.id,
          name: record.title,
          hostName: record.HostName,
          sn: isManualId(record) ? '' : record.InstanceId,
          privateIps: (record.PrivateIpAddress || []).join(', '),
          publicIps: (record.PublicIpAddresses || []).filter(Boolean).join(', '),
          cpu: record.Cpu,
          memoryGb: Math.round((record.Memory || 0) / 1024),
          diskGb: diskGb(record.DiskIds),
          osName: record.OSName,
          zone: record.ZoneId,
          env: record.Env || undefined,
          description: record.Description,
        }
      : {};
    formOpen.value = true;
    formRef.value?.clearValidate();
  }

  // 表单和表格里的值都是文本或数字，转成接口要的类型
  function toHost(values: Recordable): Recordable {
    const host: Recordable = {};
    for (const { key, label, number, ips } of FIELDS) {
      const text = String(values[key] ?? '').trim();
      if (number) {
        host[key] = Number(text || 0);
        if (!Number.isInteger(host[key])) throw new Error(`${label}要填整数`);
      } else {
        host[key] = ips ? text.split(/[\s,，;；、]+/).filter(Boolean) : text;
      }
    }
    return host;
  }

  async function handleSave() {
    try {
      await formRef.value.validate();
    } catch {
      return; // 表单里已经标出了错误
    }
    saving.value = true;
    try {
      const host = toHost(form.value);
      if (form.value.id) {
        await updateSelfHost({ ...host, id: form.value.id });
      } else {
        await createSelfHosts({ node_id: node.value.id || 0, hosts: [host] });
      }
      createMessage.success('已保存');
      formOpen.value = false;
      handleChanged();
    } catch (e) {
      console.error('保存自建机失败', e); // 错误提示由请求层统一弹出
    } finally {
      saving.value = false;
    }
  }

  function downloadTemplate() {
    jsonToSheetXlsx({
      data: [Object.fromEntries(FIELDS.map((f) => [f.label, f.example]))],
      filename: '自建机导入模板.xlsx',
      sheetName: '自建机',
    });
  }

  function handleImport(sheets: ExcelData[]) {
    const { header = [], results = [] } = sheets[0] || {};
    const missing = FIELDS.filter((f) => f.required && !header.includes(f.label));
    if (missing.length) {
      createMessage.error(`表格缺少列：${missing.map((f) => f.label).join('、')}，请使用导入模板`);
      return;
    }
    const hosts: Recordable[] = [];
    const errors: string[] = [];
    results.forEach((row, index) => {
      const values = Object.fromEntries(FIELDS.map((f) => [f.key, row[f.label]]));
      if (Object.values(values).every((v) => !String(v ?? '').trim())) return; // 空行
      const line = index + 2; // 第一行是表头
      try {
        hosts.push({ ...toHost(values), row: line });
      } catch (e: any) {
        errors.push(`第 ${line} 行：${e.message}`);
      }
    });
    if (errors.length) {
      createMessage.error(errors.slice(0, 20).join('；'));
      return;
    }
    if (!hosts.length) {
      createMessage.warning('表格里没有数据');
      return;
    }
    createConfirm({
      iconType: 'info',
      title: `导入 ${hosts.length} 台自建机`,
      content: h('div', [
        h(
          'div',
          node.value.id
            ? `将绑定到「${node.value.nodePath || node.value.title}」。`
            : '不绑定节点，之后可以在叶子节点里关联。',
        ),
        h('div', '有一行不合格时，整个文件都不会导入。'),
      ]),
      okText: '导入',
      onOk: async () => {
        importing.value = true;
        try {
          await createSelfHosts({ node_id: node.value.id || 0, hosts });
          createMessage.success(`已导入 ${hosts.length} 台`);
          handleChanged();
        } catch (e) {
          console.error('导入自建机失败', e);
        } finally {
          importing.value = false;
        }
      },
    });
  }

  const handleImportError = () => createMessage.error('文件读取失败，请使用 xlsx 格式');

  function handleDelete() {
    const rows = list.value.filter((item) => selectedKeys.value.includes(item.id));
    createConfirm({
      iconType: 'warning',
      title: `下架 ${rows.length} 台自建机`,
      content: h('div', [
        h('div', '会删除资产记录，并解除和所有节点的绑定，无法恢复：'),
        h(
          'ul',
          { class: 'mt-2 pl-5 list-disc', style: 'max-height: 240px; overflow-y: auto' },
          rows.map((r) =>
            h('li', { key: r.id }, `${r.title || r.HostName}（${r.PrivateIpAddress?.[0] || '-'}）`),
          ),
        ),
      ]),
      okText: '下架',
      okButtonProps: { danger: true },
      onOk: async () => {
        await deleteSelfHosts({ ids: rows.map((r) => r.id) });
        createMessage.success(`已下架 ${rows.length} 台`);
        selectedKeys.value = [];
        handleChanged();
      },
    });
  }
</script>
