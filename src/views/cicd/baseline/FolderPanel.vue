<template>
  <div class="folder-panel">
    <Select
      :value="instanceId"
      class="w-full"
      title="Jenkins 实例"
      placeholder="选择 Jenkins 实例"
      :options="instanceOptions"
      show-search
      option-filter-prop="label"
      @change="(value) => emit('instanceChange', Number(value))"
    />
    <div class="folder-panel__title">Jenkins 目录</div>
    <Input
      v-if="folders.length > 10"
      v-model:value="keyword"
      class="!mb-2"
      placeholder="搜索目录"
      allow-clear
    />
    <div class="folder-panel__list">
      <button
        v-for="item in visibleFolders"
        :key="item.value"
        type="button"
        class="folder-panel__item"
        :class="{ 'is-active': item.value === folder, 'is-empty': !item.count }"
        :style="{ paddingLeft: `${10 + (keyword ? 0 : item.depth * 14)}px` }"
        :title="item.value || item.label"
        :aria-pressed="item.value === folder"
        @click="emit('folderChange', item.value)"
      >
        <span class="truncate">{{ keyword ? item.value || item.label : item.label }}</span>
        <span class="folder-panel__count">{{ item.count }}</span>
      </button>
      <div v-if="!visibleFolders.length" class="folder-panel__none">没有匹配的目录</div>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed, ref } from 'vue';
  import { Input, Select } from 'ant-design-vue';
  import type { FolderItem } from './baselineFilter';

  defineOptions({ name: 'BaselineFolderPanel' });

  const props = defineProps<{
    instanceId?: number;
    instanceOptions: { label: string; value: number }[];
    folder: string;
    folders: FolderItem[];
  }>();
  const emit = defineEmits<{
    instanceChange: [value: number];
    folderChange: [value: string];
  }>();

  const keyword = ref('');
  const visibleFolders = computed(() => {
    const word = keyword.value.trim().toLowerCase();
    if (!word) return props.folders;
    return props.folders.filter((item) => `${item.value}${item.label}`.toLowerCase().includes(word));
  });
</script>

<style lang="less" scoped>
  .folder-panel {
    display: flex;
    position: sticky;
    top: 16px;
    flex: none;
    flex-direction: column;
    width: 208px;
    max-height: calc(100vh - 130px);
    margin: 16px 0 16px 16px;
    padding: 12px;
    border-radius: 6px;
    background-color: @component-background;

    &__title {
      margin: 14px 10px 6px;
      color: @text-color-secondary;
      font-size: 12px;
    }

    &__list {
      min-height: 0;
      overflow-y: auto;
    }

    &__item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      height: 32px;
      padding: 0 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: @text-color-base;
      font-size: 14px;
      line-height: 22px;
      text-align: left;
      cursor: pointer;

      &:hover,
      &:focus-visible {
        background-color: rgb(127 127 127 / 10%);
      }

      &.is-active {
        background-color: rgb(127 127 127 / 16%);
        font-weight: 600;
      }

      &.is-empty:not(.is-active) {
        opacity: 0.5;
      }
    }

    &__count {
      flex: none;
      margin-left: 8px;
      color: @text-color-secondary;
      font-size: 12px;
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }

    &__none {
      padding: 8px 10px;
      color: @text-color-secondary;
      font-size: 12px;
    }
  }

  // Claude 风格：不铺白色，用一条竖线和列表分开
  html:not([data-skin='classic']) .folder-panel {
    padding-top: 0;
    border-radius: 0;
    background-color: transparent;
  }

  html:not([data-skin='classic']) .folder-panel__item {
    &:hover,
    &:focus-visible {
      background-color: var(--shell-hover-color);
    }

    &.is-active {
      background-color: var(--primary-soft);
      color: var(--primary-color);
    }

    &.is-active .folder-panel__count {
      color: inherit;
    }
  }

  @media (max-width: 991px) {
    .folder-panel {
      position: static;
      width: auto;
      max-height: 240px;
      margin: 16px 16px 0;
    }
  }
</style>
