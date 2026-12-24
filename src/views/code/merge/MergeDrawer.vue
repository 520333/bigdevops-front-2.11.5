<template>
  <BasicDrawer
    v-bind="$attrs"
    @register="registerDrawer"
    title="审查与合并 (Merge Request)"
    width="700px"
    showFooter
    :destroyOnClose="true"
  >
    <Description @register="registerDesc" class="mb-4" />

    <div v-if="isUpdate" class="bg-gray-50 p-4 rounded-md mb-6 border border-gray-200">
      <div class="flex items-center text-lg font-bold mb-2">
        <Icon icon="ant-design:info-circle-outlined" class="text-blue-500 mr-2" />
        准备合并
      </div>
      <div class="text-gray-600">
        将把 <Tag color="cyan">{{ recordData?.sourceBranch }}</Tag> 
        合并入 <Tag color="blue">{{ recordData?.targetBranch }}</Tag>。
      </div>
      <Alert class="!mt-3" show-icon :type="mergeTip.type" :message="mergeTip.text" />
    </div>

    <BasicForm @register="registerForm" v-if="isUpdate" />

    <template #footer>
      <Space>
        <a-button @click="closeDrawer">取消</a-button>
        <Popconfirm v-if="isUpdate" title="确定拒绝并关闭这个合并请求吗？" @confirm="handleReject">
          <a-button danger>拒绝 (Close MR)</a-button>
        </Popconfirm>
        <a-button 
          v-if="isUpdate"
          type="primary" 
          style="background-color: var(--success-color); border-color: var(--success-color);" 
          :loading="submitLoading"
          :disabled="recordData?.mergeState === 'conflict'"
          @click="handleDoMerge"
        >
          确认合并 (Merge)
        </a-button>
      </Space>
    </template>
  </BasicDrawer>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue';
  import { Alert, Popconfirm, Space, Tag, message } from 'ant-design-vue';
  import { BasicDrawer, useDrawerInner } from '@/components/Drawer';
  import { Description, useDescription } from '@/components/Description';
  import { BasicForm, useForm } from '@/components/Form';
  import Icon from '@/components/Icon/Icon.vue';
  import { mergeMergeRequest, closeMergeRequest } from '@/api/code/repo';
  
  const emit = defineEmits(['success', 'register']);
  const submitLoading = ref(false);
  const recordData = ref<Recordable | null>(null);
  // 冲突状态来自 Git 平台
  const mergeTip = computed((): { type: 'success' | 'error' | 'warning'; text: string } => {
    switch (recordData.value?.mergeState) {
      case 'ok':
        return { type: 'success', text: '没有代码冲突，可以合并' };
      case 'conflict':
        return { type: 'error', text: '有代码冲突，请先解决冲突再合并' };
      default:
        return { type: 'warning', text: 'Git 平台暂时没有确认能否合并，可能有冲突或检查未通过' };
    }
  });

  // 1. 详情组件配置
  const [registerDesc, { setDescProps }] = useDescription({
    column: 2,
    schema: [
      { field: 'title', label: 'MR 标题', span: 2 },
      { field: 'author', label: '提交人' },
      { field: 'time', label: '更新时间' },
      { field: 'repo', label: '代码仓库', span: 2 },
    ],
  });

  // 2. 合并表单配置 (策略与操作)
  const [registerForm, { validate, resetFields }] = useForm({
    labelWidth: 120,
    baseColProps: { span: 24 },
    schemas: [
      {
        field: 'mergeStrategy',
        label: '合并策略',
        component: 'RadioGroup',
        defaultValue: 'merge',
        componentProps: {
          options: [
            { label: 'Create a merge commit (保留所有提交历史)', value: 'merge' },
            { label: 'Squash and merge (压缩为一个提交)', value: 'squash' },
          ]
        },
      },
      {
        field: 'deleteSource',
        label: '分支清理',
        component: 'Switch',
        defaultValue: false,
        helpMessage: '合并成功后，是否自动删除源分支？长期使用的分支不要删除',
        componentProps: { checkedChildren: '是', unCheckedChildren: '否' }
      },
      {
        field: 'message',
        label: '合并留言',
        component: 'InputTextArea',
        componentProps: { rows: 3, placeholder: '可输入 Review 意见或合并备注...' }
      }
    ],
    showActionButtonGroup: false, // 隐藏默认按钮，使用 Drawer 的 footer
  });

  const isUpdate = ref(true);

  // 3. 抽屉数据初始化
  const [registerDrawer, { setDrawerProps, closeDrawer }] = useDrawerInner(async (data) => {
    resetFields();
    setDrawerProps({ confirmLoading: false });
    
    isUpdate.value = !!data?.isUpdate;

    if (data?.record) {
      recordData.value = data.record;
      // 附加代码仓库名称
      data.record.repo = data.record.searchParams?.fullName;
      
      // 将列表传过来的数据注入 Description 组件
      setDescProps({ data: data.record });
    }
  });

  // 4. 执行合并操作
  async function handleDoMerge() {
    try {
      const values = await validate();
      submitLoading.value = true;

      const { serverId, repoId, fullName } = recordData.value?.searchParams || {};

      const payload = {
        serverId,
        repoId,
        fullName,
        mrId: recordData.value?.iid || recordData.value?.id,
        strategy: values.mergeStrategy,
        deleteSourceBranch: values.deleteSource,
        message: values.message
      };

      await mergeMergeRequest(payload);
      
      message.success(`分支 ${recordData.value?.sourceBranch} 已成功合并！`);
      closeDrawer();
      emit('success'); // 通知列表刷新

    } catch (error: any) {
      // Form validation error or API error
      console.error('合并操作失败', error);
      if (error?.message) {
        // Axios error intercepted by vben usually shows message, but just in case
      }
    } finally {
      submitLoading.value = false;
    }
  }

  // 5. 拒绝/关闭 MR
  async function handleReject() {
    try {
      submitLoading.value = true;
      const { serverId, repoId, fullName } = recordData.value?.searchParams || {};
      const payload = {
        serverId,
        repoId,
        fullName,
        mrId: recordData.value?.iid || recordData.value?.id,
      };

      await closeMergeRequest(payload);
      message.warning('已拒绝/关闭该合并请求');
      closeDrawer();
      emit('success');
    } catch (error) {
      console.error('关闭请求失败', error);
    } finally {
      submitLoading.value = false;
    }
  }
</script>