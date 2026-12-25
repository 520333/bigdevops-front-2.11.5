<template>
  <LogDrawer
    ref="logRef"
    :open="open"
    :title="podName"
    :fileName="`${podName}-${container || 'container'}`"
    :getSource="getSource"
    @update:open="(value) => emit('update:open', value)"
  >
    <template #source>
      <Select
        v-model:value="container"
        size="small"
        class="min-w-40"
        title="容器"
        :options="containers.map((value) => ({ label: value, value }))"
        :dropdown-match-select-width="false"
        @change="logRef?.connect()"
      />
      <span>{{ clusterName }} / {{ namespace }}</span>
    </template>
  </LogDrawer>
</template>

<script lang="ts" setup>
  import { nextTick, ref, watch } from 'vue';
  import { Select } from 'ant-design-vue';
  import { LogDrawer, type LogDrawerInstance } from '@/components/LogDrawer';

  const props = defineProps<{
    open: boolean;
    clusterName: string;
    namespace: string;
    podName: string;
    containers: string[];
  }>();
  const emit = defineEmits(['update:open']);

  const logRef = ref<LogDrawerInstance>();
  const container = ref('');

  function getSource() {
    const { clusterName, namespace, podName } = props;
    if (!clusterName || !namespace || !podName) return '没有选择 Pod';
    return {
      path: '/api/k8s/wsK8sPodLogs',
      params: { clusterName, namespace, name: podName, container: container.value },
    };
  }

  watch(
    () => props.open,
    async (open) => {
      if (!open) return;
      container.value = props.containers?.[0] || '';
      await nextTick();
      logRef.value?.connect();
    },
  );
</script>
