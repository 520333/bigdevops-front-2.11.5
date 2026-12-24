import { defineConfig, presetTypography, presetUno } from 'unocss';

// 颜色值在 src/design/skin.less，跟随主题切换。需要固定蓝色时请用 sky
const skinScale = (name: string) =>
  Object.fromEntries(
    [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((level) => [
      level,
      `rgb(var(--${name}-${level}))`,
    ]),
  );

export default defineConfig({
  presets: [presetUno(), presetTypography()],
  theme: {
    colors: {
      gray: skinScale('gray'),
      zinc: skinScale('gray'),
      blue: skinScale('accent'),
    },
  },
});
