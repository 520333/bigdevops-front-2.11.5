<template>
  <Select
    v-model:value="value"
    show-search
    allow-clear
    :filter-option="false"
    :options="options"
    :not-found-content="hint"
    :dropdown-match-select-width="420"
    placeholder="搜索节点 / IP / 实例名 / 域名"
    class="w-full mb-3"
    @search="handleSearch"
    @select="handleSelect"
  >
    <template #option="option">
      <template v-if="option.options">{{ option.label }}</template>
      <div v-else class="leading-tight py-1">
        <div class="truncate">
          {{ option.label }}
          <span v-if="option.detail" class="text-xs text-gray-400 ml-1">{{ option.detail }}</span>
        </div>
        <div class="text-xs text-gray-400 truncate" :title="option.path">{{ option.path }}</div>
      </div>
    </template>
  </Select>
</template>

<script lang="ts" setup>
  import { nextTick, ref } from 'vue';
  import { Select } from 'ant-design-vue';
  import { useDebounceFn } from '@vueuse/core';
  import { fetchResourceByNode, getStreeNodeSelect } from '@/api/demo/system';

  const emit = defineEmits(['select']);

  const NODE_LIMIT = 20;
  // 资源类型对应的页签
  const GROUPS = [
    { type: 'ecs', label: 'ECS', tab: '2' },
    { type: 'elb', label: 'ELB', tab: '3' },
    { type: 'rds', label: 'RDS', tab: '5' },
    { type: 'dns', label: 'DNS', tab: '4' },
  ];

  const value = ref<string>();
  const options = ref<any[]>([]);
  const hint = ref('输入关键字开始搜索');
  let seq = 0;

  const search = useDebounceFn(async (keyword: string, current: number) => {
    if (current !== seq) return;
    const [nodeResult, resourceResult] = await Promise.allSettled([
      getStreeNodeSelect(),
      fetchResourceByNode({ keyword }),
    ]);
    if (current !== seq) return; // 已经输入了新的关键字

    const nodes: any[] = (nodeResult.status === 'fulfilled' && nodeResult.value) || [];
    const hits: any[] =
      (resourceResult.status === 'fulfilled' && resourceResult.value?.items) || [];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const ancestorsOf = (id: number) => {
      const ids: number[] = [];
      let pid = nodeMap.get(id)?.pId;
      while (pid && nodeMap.has(pid) && !ids.includes(pid)) {
        ids.push(pid);
        pid = nodeMap.get(pid).pId;
      }
      return ids;
    };

    const kw = keyword.toLowerCase();
    const groups = [
      {
        label: '节点',
        options: nodes
          .filter((n) => n.title.toLowerCase().includes(kw))
          .slice(0, NODE_LIMIT)
          .map((n) => ({
            value: `node-${n.id}`,
            label: n.title,
            path: n.nodePath,
            target: { nodeId: n.id, ancestors: ancestorsOf(n.id) },
          })),
      },
      ...GROUPS.map(({ type, label, tab }) => ({
        label,
        options: hits
          .filter((hit) => hit.type === type)
          .flatMap((hit, index) => {
            const base = { label: hit.name, detail: hit.detail };
            const nodeIds = hit.nodeIds.filter((id: number) => nodeMap.has(id));
            if (!nodeIds.length) {
              return [{ ...base, value: `${type}-${index}`, path: '未绑定节点', disabled: true }];
            }
            // 绑定了多个节点时每个节点一条
            return nodeIds.map((id: number) => ({
              ...base,
              value: `${type}-${index}-${id}`,
              path: nodeMap.get(id).nodePath,
              target: { nodeId: id, ancestors: ancestorsOf(id), tab, keyword: hit.keyword },
            }));
          }),
      })),
    ];
    options.value = groups.filter((group) => group.options.length);
    const failed = nodeResult.status === 'rejected' || resourceResult.status === 'rejected';
    hint.value = failed ? '搜索失败，请重试' : '没有找到匹配的节点或资源';
  }, 300);

  const handleSearch = (text: string) => {
    const keyword = text.trim();
    seq++;
    options.value = [];
    hint.value = keyword ? '搜索中…' : '输入关键字开始搜索';
    if (keyword) search(keyword, seq);
  };

  const handleSelect = (_: any, option: any) => {
    emit('select', option.target);
    handleSearch('');
    // 选完清空，方便下次搜索。要等组件写完选中值再清
    nextTick(() => (value.value = undefined));
  };
</script>
