<template>
  <div :class="prefixCls" class="relative w-full h-full px-4">
    <!-- 右上角控制栏（与原版保持一致） -->
    <div class="flex items-center absolute right-4 top-4 z-20">
      <AppSkinToggle class="enter-x mr-3 text-lg" />
      <AppDarkModeToggle class="enter-x mr-2" v-if="!sessionTimeout" />
      <AppLocalePicker class="enter-x" :show-text="false"
        v-if="!sessionTimeout && showLocale" />
    </div>

    <!-- 小屏幕 Logo (原版标准) -->
    <span class="-enter-x xl:hidden">
      <AppLogo :alwaysShowTitle="true" />
    </span>

    <!-- 主体容器 (原版标准结构：container relative h-full py-2 mx-auto sm:px-10) -->
    <div class="container relative h-full py-2 mx-auto sm:px-10">
      <div class="flex h-full">
        <!-- 左侧平台展示区 (原版标准结构：hidden min-h-full pl-4 mr-4 xl:flex xl:flex-col xl:w-6/12) -->
        <div class="hidden min-h-full pl-4 mr-4 xl:flex xl:flex-col xl:w-6/12">
          <AppLogo class="-enter-x" />
          <div class="my-auto">
            <h1 class="m-0 text-5xl hero-title -enter-x">统一运维平台</h1>
            <p class="mt-4 mb-0 text-base hero-desc -enter-x">
              集群管理 · 持续交付 · 监控告警 · 资产管理
            </p>
          </div>
        </div>

        <!-- 右侧表单区 (原版标准结构：flex w-full h-full py-5 xl:h-auto xl:py-0 xl:my-0 xl:w-6/12) -->
        <div class="flex w-full h-full py-5 xl:h-auto xl:py-0 xl:my-0 xl:w-6/12">
          <div :class="`${prefixCls}-form`"
            class="relative w-full px-5 py-7 mx-auto my-auto rounded-2xl shadow-sm xl:ml-16 sm:px-8 xl:p-6 sm:w-[380px] lg:w-[400px] xl:w-[410px] enter-x">
            <h2 class="text-2xl m-0 mb-5 form-title enter-x">登录 BigDevOps</h2>

            <!-- 单点登录：只显示后端已启用的方式 -->
            <div v-if="hasSso" class="flex flex-col gap-2.5 enter-x">
              <Button v-if="methods.oidc" type="primary" size="large" block class="sso-btn" :loading="ssoLoading === 'oidc'"
                :disabled="!!ssoLoading" @click="handleSso('oidc')">
                <template #icon>
                  <SafetyCertificateOutlined />
                </template>
                Keycloak 登录
              </Button>
              <Button v-if="methods.dingtalk" :type="methods.oidc ? 'default' : 'primary'" size="large" block
                class="sso-btn" :loading="ssoLoading === 'dingtalk'" :disabled="!!ssoLoading"
                @click="handleSso('dingtalk')">
                <template #icon>
                  <DingtalkCircleFilled />
                </template>
                钉钉登录
              </Button>
            </div>
            <Divider v-if="hasSso" plain class="login-divider enter-x">或使用账号密码</Divider>

            <!-- 账号密码 -->
            <form class="enter-x" @submit.prevent="handleLogin">
              <div class="mb-3">
                <Input size="large" v-model:value="formData.account" autocomplete="username"
                  :placeholder="t('sys.login.userName')" :aria-label="t('sys.login.userName')">
                  <template #prefix>
                    <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"
                      class="text-gray-400">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  </template>
                </Input>
              </div>
              <div class="mb-4">
                <InputPassword size="large" visibilityToggle v-model:value="formData.password"
                  autocomplete="current-password" :placeholder="t('sys.login.password')"
                  :aria-label="t('sys.login.password')">
                  <template #prefix>
                    <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"
                      class="text-gray-400">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </template>
                </InputPassword>
              </div>
              <Button :type="hasSso ? 'default' : 'primary'" html-type="submit" size="large" block :loading="loading">
                {{ t('sys.login.loginButton') }}
              </Button>
              <div class="mt-2 text-right">
                <Button type="link" size="small" class="forgot-link-btn !p-0" @click="handleForgotTip">
                  {{ t('sys.login.forgetPassword') }}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, reactive, computed } from 'vue';
import { Button, Input, Divider } from 'ant-design-vue';
import { DingtalkCircleFilled, SafetyCertificateOutlined } from '@ant-design/icons-vue';
import { AppDarkModeToggle, AppLocalePicker, AppLogo, AppSkinToggle } from '@/components/Application';
import { useDesign } from '@/hooks/web/useDesign';
import { useI18n } from '@/hooks/web/useI18n';
import { useLocaleStore } from '@/store/modules/locale';
import { useUserStore } from '@/store/modules/user';
import { useMessage } from '@/hooks/web/useMessage';
import {
  getLoginMethods,
  LoginMethods,
  SsoProvider,
} from '@/api/sys/user';
import { useSso } from './useSso';

defineProps({
  sessionTimeout: {
    type: Boolean,
  },
});

const InputPassword = Input.Password;

const userStore = useUserStore();
const { prefixCls } = useDesign('login-devops');
const { t } = useI18n();
const localeStore = useLocaleStore();
const showLocale = computed(() => localeStore.getShowPicker);
const { notification, createMessage, createConfirm } = useMessage();

const loading = ref(false);
const ssoLoading = ref<SsoProvider | ''>('');
const { startSso } = useSso();

const methods = ref<LoginMethods>({ oidc: true, dingtalk: false });
const hasSso = computed(() => methods.value.oidc || methods.value.dingtalk);

const formData = reactive({
  account: '',
  password: '',
});

getLoginMethods()
  .then((res) => (methods.value = res))
  // 后端还没有这个接口时，两种方式都显示
  .catch(() => (methods.value = { oidc: true, dingtalk: true }));

// 忘记密码提示
function handleForgotTip() {
  createConfirm({
    iconType: 'info',
    title: '忘记密码',
    content: '请联系管理员重置密码；如果有单点登录账号，可以直接使用单点登录。',
  });
}

// 登录提交
async function handleLogin() {
  if (!formData.account.trim()) {
    createMessage.warning('请输入账号');
    return;
  }
  if (!formData.password) {
    createMessage.warning('请输入密码');
    return;
  }

  try {
    loading.value = true;
    const userInfo = await userStore.login({
      username: formData.account.trim(),
      password: formData.password,
      mode: 'none',
    });

    if (userInfo) {
      notification.success({
        message: 'BigDevOps 登录成功',
        description: `欢迎回来，${userInfo.realName || userInfo.username}！`,
        duration: 3,
      });
    }
  } catch (error: any) {
    createMessage.error(error?.message || '登录验证失败，请检查账号密码或后端服务状态');
  } finally {
    loading.value = false;
  }
}

async function handleSso(provider: SsoProvider) {
  ssoLoading.value = provider;
  try {
    // 成功后浏览器会离开本页，保持加载状态
    await startSso(provider);
  } catch (error: any) {
    ssoLoading.value = '';
    createMessage.error(error?.message || '单点登录失败，请稍后重试');
  }
}
</script>

<style lang="less">
@prefix-cls: ~'@{namespace}-login-devops';
@logo-prefix-cls: ~'@{namespace}-app-logo';

.@{prefix-cls} {
  min-height: 100%;
  overflow: hidden;
  background-color: var(--shell-background-color);
  color: var(--text-color);

  /* 左侧色块 */
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    width: 48%;
    height: 100%;
    background-color: var(--login-panel-color);

    /* stylelint-disable-next-line media-query-no-invalid */
    @media (max-width: @screen-xl) {
      display: none;
    }
  }

  .hero-title,
  .form-title {
    font-family: var(--font-heading);
    font-weight: 600;
  }

  .hero-desc {
    color: var(--text-color-soft);
  }

  .@{logo-prefix-cls} {
    position: absolute;
    top: 12px;
    height: 30px;

    &__title {
      color: var(--text-color);
      font-size: 16px;
    }

    img {
      width: 32px;
    }
  }

  .container {
    .@{logo-prefix-cls} {
      display: flex;
      width: 60%;
      height: 80px;

      &__title {
        font-size: 24px;
      }

      img {
        width: 48px;
      }
    }
  }

  /* 输入框容器标准宽度与眼睛图标约束 (避免眼睛图标被内层 input 挤出框外) */
  .ant-input-affix-wrapper {
    width: 100% !important;

    >input.ant-input {
      min-width: 0 !important;
      width: auto !important;
      flex: 1 1 auto;
    }

    .ant-input-suffix {
      display: inline-flex;
      align-items: center;
      margin-left: 6px;
      flex-shrink: 0;
    }
  }

  /* 普通无 affix 的独立输入框宽度 */
  :not(.ant-input-affix-wrapper)>input:not([type='checkbox']) {
    width: 100%;
  }

  /* 浏览器自动填充时保持主题里的文字和背景颜色 */
  input:-webkit-autofill {
    -webkit-text-fill-color: var(--text-color) !important;
    box-shadow: 0 0 0 1000px var(--component-background-color) inset !important;
  }

  &-form {
    width: 410px;
    max-width: 100%;
    border: 1px solid var(--border-color);
    background-color: var(--component-background-color);
  }

  .sso-btn {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .login-divider {
    margin: 18px 0;
    color: var(--text-color-soft);
    font-size: 12px;
  }
}

/* 经典蓝主题：左侧保留原来的蓝色弧形背景 */
html[data-skin='classic'] .@{prefix-cls} {
  /* stylelint-disable-next-line media-query-no-invalid */
  @media (min-width: (@screen-xl + 1)) {
    &::before {
      width: 100%;
      margin-left: -48%;
      background-image: url('@/assets/svg/login-bg.svg');
      background-repeat: no-repeat;
      background-position: 100%;
      background-size: auto 100%;
    }

    .hero-title,
    .container .@{logo-prefix-cls}__title {
      color: #fff;
    }

    .hero-desc {
      color: rgb(255 255 255 / 75%);
    }
  }
}

html[data-skin='classic'][data-theme='dark'] .@{prefix-cls} {
  background-color: #293146;

  &::before {
    background-image: url('@/assets/svg/login-bg-dark.svg');
  }
}
</style>
