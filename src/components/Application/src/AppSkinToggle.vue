<template>
  <Tooltip :title="tip" placement="bottomRight">
    <span
      class="inline-flex items-center cursor-pointer"
      role="button"
      tabindex="0"
      :aria-label="tip"
      @click="toggleSkin"
      @keydown.enter="toggleSkin"
    >
      <SkinOutlined />
    </span>
  </Tooltip>
</template>
<script lang="ts" setup>
  import { computed } from 'vue';
  import { Tooltip } from 'ant-design-vue';
  import { SkinOutlined } from '@ant-design/icons-vue';
  import { useSkin } from '@/hooks/setting/useSkin';

  const { nextSkinLabel, toggleSkin } = useSkin();
  const tip = computed(() => `切换到${nextSkinLabel.value}`);
</script>
