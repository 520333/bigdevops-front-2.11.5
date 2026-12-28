import { h } from 'vue';
import { Tag, Tooltip } from 'ant-design-vue';

const validIps = (ips?: string[]) => (ips || []).filter(Boolean);

// 显示第一个 IP，其余的收进「+N」，悬浮时列出全部
export function renderIps(value?: string[]) {
  const ips = validIps(value);
  if (ips.length <= 1) return ips[0] || '-';
  return h(Tooltip, { title: () => ips.map((ip) => h('div', { key: ip }, ip)) }, () =>
    h('span', [ips[0], h(Tag, { class: 'ml-1 mr-0' }, () => `+${ips.length - 1}`)]),
  );
}

export const joinIps = (value?: string[]) => validIps(value).join(', ') || '-';

const ECS_STATUS = {
  running: { color: 'success', cloud: '运行中', self: '在线' },
  stopped: { color: 'error', cloud: '已停止', self: '离线' },
  unknown: { color: 'default', cloud: '未知', self: '未装 Agent' },
};

// 自建机的状态由 Agent 心跳决定，和云主机的叫法不同
export function ecsStatus(record: any): { color: string; label: string } {
  const status = ECS_STATUS[(record.Status || '').toLowerCase()];
  if (!status) return { color: 'processing', label: record.Status || '-' };
  return {
    color: status.color,
    label: record.Vendor === 'self' ? status.self : status.cloud,
  };
}
