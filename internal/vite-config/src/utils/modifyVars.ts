import { resolve } from 'node:path';

// @ts-ignore: typo
/* import { getThemeVariables } from 'ant-design-vue/dist/theme'; */
import { theme } from 'ant-design-vue/lib';
import convertLegacyToken from 'ant-design-vue/lib/theme/convertLegacyToken';

const { defaultAlgorithm, defaultSeed } = theme;
/**
 * less global variable
 */
export function generateModifyVars() {
  // const modifyVars = getThemeVariables();
  const mapToken = defaultAlgorithm(defaultSeed);
  // 兼容变量里有 fade(@primary-color, 12%) 这类写法，而主题色是 CSS 变量，编译时无法计算，直接使用原色
  const v3Token = Object.fromEntries(
    Object.entries(convertLegacyToken(mapToken)).map(([key, value]) => [
      key,
      typeof value === 'string'
        ? value.replace(
            /\b(?:fade|lighten|darken|tint|shade)\((@(?:primary|success|warning|error)-color),[^)]*\)/g,
            '$1',
          )
        : value,
    ]),
  );
  return {
    ...v3Token,
    // reference:  Avoid repeated references
    hack: `true; @import (reference) "${resolve('src/design/config.less')}";`,
    // 颜色由 src/design/skin.less 的 CSS 变量提供，运行时可以切换主题。
    // 因此 less 里不能对它们使用 fade / lighten / darken，请改用对应的 --xxx-soft / --xxx-hover 变量
    'primary-color': 'var(--primary-color)',
    'info-color': 'var(--info-color)',
    'processing-color': 'var(--info-color)',
    'success-color': 'var(--success-color)',
    'error-color': 'var(--error-color)',
    'warning-color': 'var(--warning-color)',
    'font-size-base': '14px', //  Main font size
    'border-radius-base': '8px', //  Component/float fillet
    'link-color': 'var(--primary-color)', //   Link color
  };
}
