import type { Component, VNode } from 'vue';
import { cloneVNode, defineComponent, getCurrentInstance, h, onErrorCaptured, ref } from 'vue';
import { Button, Result } from 'ant-design-vue';

const boundaries = new WeakMap<object, Component>();

/** 错误是否已经让整个页面无法使用；点击、请求等报错不算 */
function isPageBroken(info: string) {
  // 开发环境是文字说明，生产环境是带错误编号的链接：0 初始化，1 渲染，15 更新
  return /^(setup function|render function|component update)$|#runtime-(0|1|15)$/.test(info);
}

/**
 * 给页面包一层错误隔离：页面出错只影响自己，不会让后面打开的页面空白。
 * keep-alive 按组件名缓存，所以每个页面对应一个同名的外层组件。
 */
function getBoundary(page: any): Component {
  const cached = boundaries.get(page);
  if (cached) return cached;

  const boundary = defineComponent({
    name: page.name || page.__name,
    inheritAttrs: false,
    setup(_, { slots }) {
      const failed = ref(false);
      const retryCount = ref(0);
      const self = getCurrentInstance();

      onErrorCaptured((err, instance, info) => {
        if (!failed.value && isPageBroken(info)) {
          const isPage = instance?.$?.type === page;
          const isUpdate = /update$|-15$/.test(info);
          // 等本轮更新结束再切换
          queueMicrotask(() => {
            // 页面里某个子组件出错：只有整页都没内容时才算页面出错
            const isBlank = self?.subTree?.el?.nodeType === Node.COMMENT_NODE;
            if (isPage || isUpdate || isBlank) failed.value = true;
          });
        }
        // 有全局错误处理就交给它；否则在这里打印并拦下，开发环境继续往上抛会中断整个界面的更新
        if (self?.appContext.config.errorHandler) return;
        console.error(err);
        return false;
      });

      function retry() {
        retryCount.value++;
        failed.value = false;
      }

      return () => {
        if (failed.value) {
          return (
            <Result status="error" title="页面出错了" subTitle="可以重试，或先使用其他页面">
              {{
                extra: () => (
                  <Button type="primary" onClick={retry}>
                    {() => '重试'}
                  </Button>
                ),
              }}
            </Result>
          );
        }
        const vnode = slots.default?.()[0] as VNode;
        return cloneVNode(vnode, { key: retryCount.value });
      };
    },
  });
  boundaries.set(page, boundary);
  return boundary;
}

export function wrapPage(vnode: VNode | undefined, key: string) {
  if (!vnode) return undefined;
  return h(getBoundary(vnode.type), { key }, { default: () => [vnode] });
}
