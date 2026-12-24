<template>
  <div class="flex flex-col items-center justify-center h-screen">
    <Spin size="large" tip="正在通过 Keycloak 单点登录授权中，请稍候..." />
  </div>
</template>

<script lang="ts" setup>
  import { onMounted } from 'vue';
  import { useRoute } from 'vue-router';
  import { Spin, message } from 'ant-design-vue';
  import { useSso } from './useSso';

  const route = useRoute();
  const { finishSso, backToLogin } = useSso();

  onMounted(async () => {
    // 兼容 Hash 模式下 code 在 hash 内或 hash 外的情况
    const urlParams = new URLSearchParams(window.location.search);
    const code = (route.query.code as string) || urlParams.get('code') || '';
    const state = (route.query.state as string) || urlParams.get('state') || '';

    if (!code) {
      message.error('授权失败，未获取到 code');
      backToLogin();
      return;
    }

    try {
      await finishSso('oidc', code, state);
      message.success('Keycloak 登录成功');
    } catch (err: any) {
      message.error(err?.message || 'Keycloak 登录失败');
      backToLogin();
    }
  });
</script>
