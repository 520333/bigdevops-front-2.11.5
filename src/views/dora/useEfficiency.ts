import { computed, onActivated, onDeactivated, onMounted, reactive, ref, watch } from 'vue';
import { EfficiencyOverview, getEfficiency } from '@/api/dashboard';

// 两个页面共用筛选条件，切换页面时保持一致。env 为 undefined 时由后端选择默认环境
export const efficiencyFilter = reactive({
  days: 30,
  env: undefined as string | undefined,
  project: '',
});

export function useEfficiency() {
  const data = ref<EfficiencyOverview>();
  const loading = ref(false);
  const errorText = ref('');
  const filterKey = computed(() => JSON.stringify(efficiencyFilter));
  let loadedKey = '';
  let active = true;
  let requestId = 0;

  async function reload() {
    const id = ++requestId;
    loading.value = true;
    loadedKey = filterKey.value;
    try {
      const { days, env, project } = efficiencyFilter;
      const res = await getEfficiency({ days, env, project: project || undefined });
      if (id !== requestId) return;
      if (!res?.trend || !res.current) throw new Error('后端版本较旧，请更新后端后再查看效能度量');
      data.value = res;
      errorText.value = '';
    } catch (err: any) {
      if (id !== requestId) return;
      loadedKey = '';
      errorText.value = err?.response?.data?.message || err?.message || '效能数据加载失败';
    } finally {
      if (id === requestId) loading.value = false;
    }
  }

  watch(filterKey, () => active && reload());
  onMounted(() => loadedKey || reload());
  onDeactivated(() => (active = false));
  // 页面有缓存：在另一个页面改过筛选条件时，回来后重新加载
  onActivated(() => {
    active = true;
    if (loadedKey !== filterKey.value) reload();
  });

  return { data, loading, errorText, reload };
}
