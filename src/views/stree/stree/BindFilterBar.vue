<template>
  <div class="mb-3 flex flex-wrap items-center gap-3">
    <Select
      v-model:value="vendor"
      :options="vendorOptions"
      placeholder="全部厂商"
      allow-clear
      style="width: 140px"
    />
    <Select
      v-if="accountOptions.length"
      v-model:value="account"
      :options="accountOptions"
      placeholder="全部账号"
      allow-clear
      show-search
      style="width: 220px"
    />
    <Checkbox v-model:checked="unboundOnly">只看未绑定</Checkbox>
  </div>
</template>

<script lang="ts" setup>
  import { Checkbox, Select } from 'ant-design-vue';

  defineProps<{ vendorOptions: any[]; accountOptions: any[] }>();
  const vendor = defineModel<string>('vendor');
  const account = defineModel<string>('account');
  const unboundOnly = defineModel<boolean>('unboundOnly');
</script>
