<template>
  <ConfigProvider :locale="getAntdLocale" :theme="themeConfig">
    <AppProvider>
      <RouterView />
    </AppProvider>
  </ConfigProvider>
</template>

<script lang="ts" setup>
  import { AppProvider } from '@/components/Application';
  import { useTitle } from '@/hooks/web/useTitle';
  import { useLocale } from '@/locales/useLocale';
  import { ConfigProvider } from 'ant-design-vue';

  import { useDarkModeTheme } from '@/hooks/setting/useDarkModeTheme';
  import 'dayjs/locale/zh-cn';
  import { computed } from 'vue';
  import { useSkin } from '@/hooks/setting/useSkin';

  // support Multi-language
  const { getAntdLocale } = useLocale();

  const { isDark, darkTheme } = useDarkModeTheme();

  const { skinConfig } = useSkin();

  const themeConfig = computed(() => {
    const { token, lightToken, darkToken } = skinConfig.value;
    return {
      ...(isDark.value ? darkTheme : {}),
      token: { ...token, ...(isDark.value ? darkToken : lightToken) },
    };
  });
  // Listening to page changes and dynamically changing site titles
  useTitle();
</script>
