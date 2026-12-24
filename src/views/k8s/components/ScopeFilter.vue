<template>
  <div class="flex items-center flex-wrap gap-2">
    <Select
      v-model:value="cluster"
      class="w-44"
      placeholder="选择集群"
      title="集群"
      :options="clusterOptions"
      show-search
      @change="emit('clusterChange')"
    />
    <Select
      v-model:value="namespace"
      class="w-44"
      placeholder="选择命名空间"
      title="命名空间"
      :options="namespaceOptions"
      show-search
      @change="emit('namespaceChange')"
    />
    <InputSearch
      v-model:value="keyword"
      class="!w-60"
      :placeholder="placeholder"
      allow-clear
      @search="emit('search')"
    />
  </div>
</template>

<script lang="ts" setup>
  import { InputSearch, Select } from 'ant-design-vue';

  defineOptions({ name: 'K8sScopeFilter' });

  interface Option {
    label: string;
    value: string;
  }

  defineProps<{
    clusterOptions: Option[];
    namespaceOptions: Option[];
    placeholder?: string;
  }>();
  const cluster = defineModel<string>('cluster');
  const namespace = defineModel<string>('namespace');
  const keyword = defineModel<string>('keyword');
  const emit = defineEmits(['clusterChange', 'namespaceChange', 'search']);
</script>
