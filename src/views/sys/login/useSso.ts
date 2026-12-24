import { useRouter } from 'vue-router';
import { PageEnum } from '@/enums/pageEnum';
import { PAGE_NOT_FOUND_NAME } from '@/router/constant';
import { useUserStore } from '@/store/modules/user';
import { getSsoLoginUrl, ssoCallback, SsoProvider } from '@/api/sys/user';

// 单点登录会离开本站，路由上的 redirect 参数会丢失，所以先存在当前标签页里
const REDIRECT_KEY = 'bigdevops_sso_redirect';

/** 与路由守卫使用相同的解码方式，格式不正确时忽略 */
function decodeRedirect(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

export function useSso() {
  const router = useRouter();
  const userStore = useUserStore();

  /** 记住要返回的页面，然后跳转到单点登录 */
  async function startSso(provider: SsoProvider) {
    const redirect = decodeRedirect(router.currentRoute.value.query.redirect);
    const { url } = await getSsoLoginUrl(provider);
    if (!url) throw new Error('未获取到单点登录地址，请联系管理员检查配置');
    if (redirect) {
      sessionStorage.setItem(REDIRECT_KEY, redirect);
    } else {
      sessionStorage.removeItem(REDIRECT_KEY);
    }
    window.location.href = url;
  }

  /** 回调页：换取 Token，然后回到登录前的页面；页面不存在时进入首页 */
  async function finishSso(provider: SsoProvider, code: string, state: string) {
    const { token } = await ssoCallback(provider, { code, state });
    userStore.setToken(token);
    const userInfo = await userStore.afterLoginAction(false);

    const redirect = sessionStorage.getItem(REDIRECT_KEY);
    sessionStorage.removeItem(REDIRECT_KEY);
    const usable =
      !!redirect &&
      !router.resolve(redirect).matched.some((item) => item.name === PAGE_NOT_FOUND_NAME);
    await router.replace(usable ? redirect : userInfo?.homePath || PageEnum.BASE_HOME);
  }

  /** 登录失败：回到登录页，并保留要返回的页面 */
  function backToLogin() {
    const redirect = sessionStorage.getItem(REDIRECT_KEY);
    return router.replace({ path: PageEnum.BASE_LOGIN, query: redirect ? { redirect } : {} });
  }

  return { startSso, finishSso, backToLogin };
}
