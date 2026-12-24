// 主题风格。CSS 里用到的颜色在 src/design/skin.less，两边要保持一致
export type SkinKey = 'claude' | 'classic';

export const SKIN_STORAGE_KEY = '__APP__SKIN__'; // index.html 的加载页也会读取
export const DEFAULT_SKIN: SkinKey = 'claude';

interface SkinConfig {
  label: string;
  favicon: string;
  siderBg: string;
  darkHeaderBg: string;
  darkSiderBg: string;
  token: Recordable;
  lightToken: Recordable;
  darkToken: Recordable;
  // 图表默认配色，不填则使用 ECharts 自带的
  chartPalette?: string[];
  // 业务代码里的颜色（键，按经典蓝主题书写）在本主题中对应的颜色
  colorMap: Record<string, string>;
}

export const SKINS: Record<SkinKey, SkinConfig> = {
  claude: {
    label: 'Claude 风格',
    favicon: '/favicon-warm.ico',
    siderBg: '#f3f1e9',
    darkHeaderBg: '#1f1e1d',
    darkSiderBg: '#1b1a19',
    token: {
      colorPrimary: '#b85734',
      colorSuccess: '#4e9a6b',
      colorWarning: '#d99a1c',
      // 错误色用偏冷的红，与陶土色主色区分开
      colorError: '#d03050',
      colorInfo: '#4a7fb5',
      borderRadius: 8,
    },
    lightToken: {
      colorLink: '#b85734',
      colorTextBase: '#1f1e1b',
      colorBgLayout: '#faf9f5',
      colorBorder: '#d9d6ca',
      colorBorderSecondary: '#e8e6dc',
      colorFillAlter: '#f6f4ed',
    },
    darkToken: {
      colorPrimary: '#d97757',
      colorLink: '#e08a6b',
      colorTextBase: '#f0eee6',
      colorBgLayout: '#1f1e1d',
      colorBgContainer: '#262624',
      colorBgElevated: '#30302e',
      colorBorder: '#4a4945',
      colorBorderSecondary: '#3a3935',
    },
    chartPalette: ['#c4694a', '#6a9a78', '#d8ab52', '#5b86ad', '#86739f', '#b87a92', '#5a9494'],
    colorMap: {
      '#1890ff': '#c4694a',
      '#52c41a': '#6a9a78',
      '#faad14': '#d8ab52',
      '#fadb14': '#d8ab52',
      // 图表里只当作分类颜色，用钢蓝色避免与陶土色混淆
      '#f5222d': '#5b86ad',
      '#ff4d4f': '#d03050',
      '#722ed1': '#86739f',
      '#eb2f96': '#b87a92',
      '#13c2c2': '#5a9494',
      // 图表的文字和线条
      '#c9d1d9': '#e8e6df',
      '#8b949e': '#a8a69d',
      '#30363d': '#3a3935',
      '#333': '#1f1e1b',
      '#666': '#6f6d66',
      '#eee': '#e8e6dc',
      '#999': '#a8a69d',
    },
  },
  classic: {
    label: '经典蓝',
    favicon: '/favicon.ico',
    siderBg: '#001529',
    darkHeaderBg: '#151515',
    darkSiderBg: '#212121',
    token: {
      colorPrimary: '#0960bd',
      colorSuccess: '#55D187',
      colorWarning: '#EFBD47',
      colorError: '#ED6F6F',
      colorInfo: '#0960bd',
    },
    lightToken: {},
    darkToken: {},
    colorMap: {},
  },
};

export function isSkinKey(value: unknown): value is SkinKey {
  return typeof value === 'string' && Object.hasOwn(SKINS, value);
}
