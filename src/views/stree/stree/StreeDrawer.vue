<template>
  <BasicDrawer v-bind="$attrs" @register="registerDrawer" showFooter :title="getTitle" width="500px" @ok="handleSubmit">
    <BasicForm @register="registerForm" />
  </BasicDrawer>
</template>
<script lang="ts">
import { defineComponent, ref, computed } from 'vue';
import { BasicForm, useForm } from '@/components/Form/index';
import { formSchema } from './stree.data';
import { BasicDrawer, useDrawerInner } from '@/components/Drawer';

import { createStreeNode } from '@/api/demo/system';
import { useMessage } from '@/hooks/web/useMessage';

export default defineComponent({
  name: 'StreeDrawer',
  components: { BasicDrawer, BasicForm },
  emits: ['success', 'register'],
  setup(_, { emit }) {
    const { createMessage } = useMessage();

    const [registerForm, { resetFields, validate }] = useForm({
      labelWidth: 120,
      schemas: formSchema,
      showActionButtonGroup: false,
      baseColProps: { span: 24 },
    });

    const level = ref("");
    const pId = ref(0);
    const parentTitle = ref('');


    const [registerDrawer, { setDrawerProps, closeDrawer }] = useDrawerInner(async (data) => {
      level.value = data?.level;
      pId.value = data?.pid || 0;
      parentTitle.value = data?.title || '';
      await resetFields();
      setDrawerProps({ confirmLoading: false });

    });

    const getTitle = computed(() => (pId.value ? `新增子节点 - ${parentTitle.value}` : '新增顶级节点'));

    async function handleSubmit() {
      let values: Recordable;
      try {
        values = await validate();
      } catch {
        return; // 表单里已经标出了错误
      }
      setDrawerProps({ confirmLoading: true });
      try {
        await createStreeNode({ ...values, level: level.value, pId: pId.value });
        createMessage.success('新增节点成功');
        closeDrawer();
        emit('success', { parentId: pId.value });
      } catch (error) {
        console.error('新增节点失败', error); // 错误提示由请求层统一弹出
      } finally {
        setDrawerProps({ confirmLoading: false });
      }
    }

    return { registerDrawer, registerForm, getTitle, handleSubmit };
  },
});
</script>
