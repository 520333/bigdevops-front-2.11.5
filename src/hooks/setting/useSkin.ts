import { computed } from 'vue';
import { SKINS } from '@/settings/skinSetting';
import { applySkin, resolveSiderBg, toSkinChart, toSkinColor } from '@/logics/theme/skin';
import { updateHeaderBgColor, updateSidebarBgColor } from '@/logics/theme/updateBackground';
import { useAppStore } from '@/store/modules/app';

export function useSkin() {
  const appStore = useAppStore();
  const skin = computed(() => appStore.getSkin);
  const nextSkin = computed(() => (skin.value === 'claude' ? 'classic' : 'claude'));

  function toggleSkin() {
    const next = nextSkin.value;
    appStore.setSkin(next);
    applySkin(next);
    appStore.setProjectConfig({
      menuSetting: { bgColor: resolveSiderBg(appStore.getMenuSetting.bgColor, next) },
    });
    updateHeaderBgColor();
    updateSidebarBgColor();
  }

  return {
    skin,
    skinConfig: computed(() => SKINS[skin.value]),
    nextSkinLabel: computed(() => SKINS[nextSkin.value].label),
    toggleSkin,
    skinColor: (color: string) => toSkinColor(color, skin.value),
    skinChart: <T extends Recordable>(options: T) => toSkinChart(options, skin.value),
  };
}
