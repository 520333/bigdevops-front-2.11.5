<template>
  <span v-if="!nodes?.length" class="text-xs text-gray-400">未绑定</span>
  <div v-else class="flex flex-wrap gap-1">
    <Tooltip v-for="node in nodes" :key="node.id" :title="paths[node.id] || node.title">
      <Tag :color="node.id === currentId ? 'green' : 'default'" class="m-0 max-w-full truncate">
        {{ node.id === currentId ? '当前节点' : shortPath(node) }}
      </Tag>
    </Tooltip>
  </div>
</template>

<script lang="ts" setup>
  import { Tag, Tooltip } from 'ant-design-vue';

  const props = defineProps<{
    nodes?: any[];
    paths: Record<number, string>;
    currentId?: number;
  }>();

  // 只显示最后两级，完整路径在悬浮提示里
  const shortPath = (node: any) =>
    (props.paths[node.id] || node.title).split('.').slice(-2).join('.');
</script>
