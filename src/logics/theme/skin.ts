import { DEFAULT_SKIN, isSkinKey, SKIN_STORAGE_KEY, SkinKey, SKINS } from '@/settings/skinSetting';

/** 读取用户选择的主题，没有选过或值无效时使用默认主题 */
export function readSkin(): SkinKey {
  const saved = localStorage.getItem(SKIN_STORAGE_KEY);
  return isSkinKey(saved) ? saved : DEFAULT_SKIN;
}

/** 让 CSS 变量和浏览器标签图标跟随主题 */
export function applySkin(skin: SkinKey) {
  document.documentElement.setAttribute('data-skin', skin);
  document.querySelector('link[rel="icon"]')?.setAttribute('href', SKINS[skin].favicon);
}

/** 侧边栏颜色如果是某个主题的默认值，就换成当前主题的默认值；用户自选的颜色保持不变 */
export function resolveSiderBg(color: string | undefined, skin: SkinKey): string {
  const isDefault = !color || Object.values(SKINS).some((item) => item.siderBg === color);
  return isDefault ? SKINS[skin].siderBg : color;
}

/** 把一个颜色换成当前主题中对应的颜色，没有对应关系时原样返回 */
export function toSkinColor(color: string, skin: SkinKey): string {
  const { colorMap } = SKINS[skin];
  const mapped = colorMap[color.toLowerCase()];
  if (mapped) return mapped;

  // 图表渐变使用的半透明蓝色 rgba(24, 144, 255, x)
  const alpha = /^rgba\(24,\s*144,\s*255,\s*([\d.]+)\)$/.exec(color)?.[1];
  const blue = colorMap['#1890ff'];
  if (!alpha || !blue) return color;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(blue.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mapColors(value: any, skin: SkinKey, key = ''): any {
  if (typeof value === 'string') return toSkinColor(value, skin);
  if (Array.isArray(value)) return value.map((item) => mapColors(item, skin, key));
  if (typeof value === 'function' && key === 'color') {
    return (...args: any[]) => mapColors(value(...args), skin);
  }
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => {
        // 只处理样式，不改动业务数据里的文字
        const isText = typeof v === 'string' && !/color/i.test(k);
        return [k, isText ? v : mapColors(v, skin, k)];
      }),
    );
  }
  return value;
}

/** 把整份 ECharts 配置换成当前主题的配色 */
export function toSkinChart<T extends Recordable>(options: T, skin: SkinKey): T {
  const { chartPalette } = SKINS[skin];
  const mapped = mapColors(options, skin);
  if (!chartPalette) return mapped;
  const color = [mapped.color ?? chartPalette].flat();
  // ECharts 的浅色主题自带 colorLayer，优先级高于 color，需要一起覆盖
  return { ...mapped, color, colorLayer: [color] };
}
