<template>
  <div class="flex flex-col items-center justify-center h-screen bg-[#f0f2f5] dark:bg-[#151515]">
    <Spin size="large" tip="正在通过钉钉单点登录授权接入 BigDevOps，请稍候..." />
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
    // 兼容钉钉不同版本传参 (authCode 或 code，兼容 Hash 路由模式)
    const urlParams = new URLSearchParams(window.location.search);
    const code =
      (route.query.authCode as string) ||
      (route.query.code as string) ||
      urlParams.get('authCode') ||
      urlParams.get('code') ||
      '';
    const state = (route.query.state as string) || urlParams.get('state') || '';

    if (!code) {
      message.error('钉钉授权失败，未检测到授权凭据 authCode');
      backToLogin();
      return;
    }

    try {
      await finishSso('dingtalk', code, state);
      message.success('钉钉登录成功');
    } catch (err: any) {
      message.error(err?.message || '钉钉登录失败');
      backToLogin();
    }
  });
</script>
