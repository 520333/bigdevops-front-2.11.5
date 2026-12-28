<template>
  <Menu @click="({ key }) => emit('select', key)">
    <Menu.Item v-for="item in items" :key="item.key">
      <Icon :icon="item.icon" class="mr-2" :color="item.color" />{{ item.label }}
    </Menu.Item>
  </Menu>
</template>

<script lang="ts" setup>
  import { Menu } from 'ant-design-vue';
  import Icon from '@/components/Icon/Icon.vue';

  defineProps<{ items: { key: string; label: string; icon: string; color: string }[] }>();
  const emit = defineEmits(['select']);
</script>
