import { langOptions } from '../lang.data';
import { BasicColumn, FormSchema } from '@/components/Table';
import { h } from 'vue';
import { Badge, Popover } from 'ant-design-vue';
import { getJenkinsPipelineList } from '@/api/cicd';
import { getCodeGitServerList } from '@/api/code/server';
import { getCodeGitRepoList, getRepoBranches } from '@/api/code/repo';
import { getResourceEcsList, getK8sClusterList } from '@/api/demo/system';
import { getBuildStatus } from '@/views/dashboard/analysis/dashboard.data';
import { copyText } from '@/utils/copyTextToClipboard';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';
import { getJobStatus } from './baselineFilter';

dayjs.extend(relativeTime);

/** 文字超出时省略，悬停显示完整内容 */
const text = (value: string, className = '', title = value) =>
  h('span', { class: className, title }, value);
const GRAY = 'text-gray-500 dark:text-gray-400';
const EMPTY = () => h('span', { class: 'text-gray-400' }, '-');

const getRepoName = (repo: string) => repo.replace(/\/+$/, '').split(/[/:]/).pop()!.replace(/\.git$/, '');

/** 显示仓库名，悬停时可以选中或复制完整地址 */
function renderRepo(repo: string) {
  // 地址里如果写了账号密码，不显示也不复制
  const url = repo.replace(/\/\/[^/@]*:[^/@]*@/, '//');
  return h(
    Popover,
    { placement: 'topLeft', mouseEnterDelay: 0.3 },
    {
      default: () => h('span', { class: GRAY }, getRepoName(repo)),
      content: () =>
        h('div', { style: { display: 'flex', gap: '16px', maxWidth: '560px', fontSize: '13px' } }, [
          h('span', { style: { wordBreak: 'break-all', userSelect: 'text' } }, url),
          h('a', { style: { flexShrink: 0 }, onClick: () => copyText(url) }, '复制'),
        ]),
    },
  );
}

/** 一个月内显示“10 分钟前”，更早的显示日期 */
function formatBuildTime(time: dayjs.Dayjs) {
  return dayjs().diff(time, 'day') < 30
    ? time.locale('zh-cn').fromNow()
    : time.format('YYYY-MM-DD');
}

export const getColumns = (showFolder: () => boolean): BasicColumn[] => [
  {
    title: '服务名',
    dataIndex: 'name',
    key: 'name',
    width: 220,
    align: 'left',
    ellipsis: true,
    customRender: ({ record }) => text(record.name, 'font-semibold'),
  },
  {
    title: '目录',
    dataIndex: 'projectName',
    key: 'projectName',
    width: 110,
    align: 'left',
    ellipsis: true,
    ifShow: showFolder,
    customRender: ({ record }) => text(record.projectName || record.folder || '/', GRAY),
  },
  {
    title: '环境',
    dataIndex: 'deployEnv',
    key: 'deployEnv',
    width: 75,
    align: 'left',
    sorter: (a: any, b: any) => {
      // 按照环境生命周期权重排序 (dev -> test -> stage -> uat -> pre -> prod)，其余按字母序排
      const envWeight: Record<string, number> = {
        dev: 1,
        test: 2,
        stage: 3,
        uat: 4,
        pre: 5,
        prod: 6,
      };
      const orderA = envWeight[(a.deployEnv || '').toLowerCase()] || 99;
      const orderB = envWeight[(b.deployEnv || '').toLowerCase()] || 99;
      if (orderA !== orderB) return orderA - orderB;
      return (a.deployEnv || '').localeCompare(b.deployEnv || '');
    },
    // 只有生产环境标红，提醒操作时注意
    customRender: ({ record }) => {
      const env = record.deployEnv;
      if (!env) return EMPTY();
      const isProd = env.toLowerCase() === 'prod';
      return text(env, isProd ? 'font-semibold text-red-600 dark:text-red-400' : GRAY);
    },
  },
  {
    title: '部署',
    dataIndex: 'deployType',
    key: 'deployType',
    width: 70,
    align: 'left',
    customRender: ({ record }) => {
      const type = (record.deployType || 'bin').toLowerCase();
      return text(['k8s', 'docker'].includes(type) ? type : '主机', GRAY);
    },
  },
  {
    title: '语言',
    dataIndex: 'lang',
    key: 'lang',
    width: 95,
    align: 'left',
    customRender: ({ record }) => text(record.lang || 'Java', GRAY),
  },
  {
    title: '仓库',
    dataIndex: 'gitRepo',
    key: 'gitRepo',
    width: 170,
    align: 'left',
    ellipsis: true,
    customRender: ({ record }) => (record.gitRepo ? renderRepo(record.gitRepo) : EMPTY()),
  },
  {
    title: '状态',
    dataIndex: 'status',
    key: 'status',
    width: 85,
    align: 'left',
    customRender: ({ record }) => {
      const status = getJobStatus(record);
      const { label, color } = getBuildStatus(status);
      return h(Badge, {
        color,
        class: status === 'BUILDING' ? 'animate-pulse' : '',
        text: h('span', { style: { color } }, label),
      });
    },
  },
  {
    title: '最近构建',
    dataIndex: 'count',
    key: 'count',
    width: 165,
    align: 'left',
    ellipsis: true,
    customRender: ({ record }) => {
      if (!record.count) return h('span', { class: 'text-gray-400' }, '暂无构建');
      const branch = record.gitBranch || 'main';
      return h('span', { title: `#${record.count} ${branch}` }, [
        `#${record.count} `,
        h('span', { class: GRAY }, branch),
      ]);
    },
  },
  {
    title: '时间',
    dataIndex: 'lastBuildTime',
    key: 'lastBuildTime',
    width: 110,
    align: 'left',
    sorter: (a: any, b: any) =>
      (dayjs(a.lastBuildTime || 0).valueOf() || 0) - (dayjs(b.lastBuildTime || 0).valueOf() || 0),
    customRender: ({ record }) => {
      const time = dayjs(record.lastBuildTime || null);
      if (!time.isValid()) return EMPTY();
      const builder = record.createUserName ? `，构建人 ${record.createUserName}` : '';
      return text(formatBuildTime(time), GRAY, time.format('YYYY-MM-DD HH:mm:ss') + builder);
    },
  },
];

export const ENV_OPTIONS = [
  { label: 'dev | 开发环境', value: 'dev' },
  { label: 'test | 测试环境', value: 'test' },
  { label: 'stage | 预发环境', value: 'stage' },
  { label: 'uat | 验收环境', value: 'uat' },
  { label: 'pre | 预生产环境', value: 'pre' },
  { label: 'prod | 生产环境', value: 'prod' },
];

export interface JobFormCallbacks {
  isUpdate: () => boolean;
  isInitializing: () => boolean;
  onPipelineChange?: (option: any) => void;
  onRepoChange?: (option: any) => void;
  onBranchChange?: (branch: string) => void;
  onTargetHostsChange?: (hosts: string[], formModel: any) => void;
  onClusterChange?: (clusters: string[], formModel: any) => void;
  onDeployEnvChange?: (env: string) => void;
  onDeployTypeChange?: (type: string) => void;
  getSelectedRepoName?: () => string;
}

/**
 * 获取服务基线表单 Schema（严格遵循 Vben 联动规范）
 */
export function getJobFormSchema(callbacks?: JobFormCallbacks): FormSchema[] {
  return [
    {
      field: 'pipelineId',
      label: '流水线模版',
      component: 'ApiSelect',
      ifShow: () => !callbacks?.isUpdate?.(),
      colProps: { span: 24 },
      componentProps: ({ formModel }) => ({
        api: getJenkinsPipelineList,
        resultField: 'items',
        labelField: 'name',
        valueField: 'id',
        showSearch: true,
        allowClear: true,
        optionFilterProp: 'label',
        placeholder: '选择已装配的流水线模版',
        onChange: (_val: any, option: any) => {
          if (callbacks?.isInitializing?.()) return;
          if (_val && option) {
            callbacks?.onPipelineChange?.(option);
            if (option.lang) {
              formModel.lang = option.lang;
            }
          } else {
            callbacks?.onPipelineChange?.(null);
          }
        },
      }),
    },
    {
      field: 'gitServerId',
      label: 'Git 实例',
      component: 'ApiSelect',
      // required: true,
      colProps: { span: 8 },
      componentProps: ({ formModel }) => ({
        api: getCodeGitServerList,
        params: { page: 1, pageSize: 1000 },
        resultField: 'items',
        labelField: 'name',
        valueField: 'id',
        showSearch: true,
        allowClear: true,
        optionFilterProp: 'label',
        placeholder: '选择代码源',
        onChange: () => {
          if (callbacks?.isInitializing?.()) return;
          formModel.gitRepoId = undefined;
          formModel.gitRepo = undefined;
          formModel.gitBranch = undefined;
        },
      }),
    },
    {
      field: 'gitRepoId',
      label: '代码仓库',
      component: 'ApiSelect',
      // required: true,
      colProps: { span: 16 },
      componentProps: ({ formModel }) => ({
        api: getCodeGitRepoList,
        params: { serverId: formModel.gitServerId },
        resultField: 'items',
        labelField: 'fullName',
        valueField: 'id',
        showSearch: true,
        allowClear: true,
        dropdownMatchSelectWidth: false,
        dropdownStyle: { minWidth: '450px' },
        optionFilterProp: 'label',
        placeholder: '定位项目仓库',
        disabled: !formModel.gitServerId && !callbacks?.isUpdate?.(),
        onChange: (_val: any, option: any) => {
          if (callbacks?.isInitializing?.()) return;
          if (_val && option) {
            const fullName = option.fullName || option.name || '';
            if (fullName.includes('/')) {
              const parts = fullName.split('/');
              const groupName = parts.slice(0, -1).join('/');
              const repoName = parts[parts.length - 1];
              if (!formModel.projectName && !formModel.folder) {
                formModel.projectName = groupName;
                formModel.folder = groupName;
              }
              if (!formModel.jobName) {
                formModel.jobName = repoName;
              }
            } else {
              if (!formModel.jobName) {
                formModel.jobName = fullName;
              }
            }
            const url = option.cloneUrlSsh || option.cloneUrlHttp || option.webUrl || '';
            if (url) {
              formModel.gitRepo = url;
            }
            callbacks?.onRepoChange?.(option);
          }
        },
      }),
    },
    {
      field: 'gitRepo',
      label: 'GIT 地址',
      component: 'Input',
      required: true,
      colProps: { span: 16 },
      componentProps: {
        placeholder: '例如：git@192.168.50.100:group/repo.git',
      },
    },
    {
      field: 'gitBranch',
      label: 'Git 分支',
      component: 'ApiSelect',
      required: true,
      colProps: { span: 8 },
      defaultValue: 'main',
      componentProps: ({ formModel }) => {
        const repoUrl = formModel.gitRepo || '';
        const gitFullName =
          callbacks?.getSelectedRepoName?.() ||
          (repoUrl
            ? repoUrl
              .trim()
              .replace(/\.git$/, '')
              .split(/[/:=]/)
              .filter(Boolean)
              .slice(-2)
              .join('/')
            : '');
        return {
          api: async (params: any) => {
            if (!params?.serverId && !params?.fullName && !params?.repoId) {
              return [];
            }
            try {
              const res: any = await getRepoBranches(params, { errorMessageMode: 'none' });
              const list = res?.items || res || [];
              return Array.isArray(list) ? list : [];
            } catch (_) {
              return [];
            }
          },
          params: {
            serverId: formModel.gitServerId,
            repoId: formModel.gitRepoId,
            fullName: gitFullName,
          },
          defaultOptions: formModel.gitBranch ? [{ name: formModel.gitBranch }] : [],
          alwaysLoad: true,
          resultField: '',
          labelField: 'name',
          valueField: 'name',
          showSearch: true,
          dropdownMatchSelectWidth: false,
          dropdownStyle: { minWidth: '300px' },
          optionFilterProp: 'name',
          placeholder: '发布默认分支',
          onChange: (val: any) => {
            if (callbacks?.isInitializing?.()) return;
            callbacks?.onBranchChange?.(val);
          },
        };
      },
    },
    {
      field: 'projectName',
      label: 'Jenkins 目录',
      component: 'Input',
      helpMessage: '服务会创建在这个目录下，不填则放在根目录',
      colProps: { span: 8 },
      componentProps: {
        placeholder: '如 shop 或 shop/pay',
      },
    },
    {
      field: 'jobName',
      label: '服务名称',
      component: 'Input',
      required: true,
      colProps: { span: 8 },
      componentProps: {
        placeholder: '服务唯一标识名称',
      },
    },
    {
      field: 'lang',
      label: '语言类型',
      component: 'Select',
      defaultValue: 'Java',
      colProps: { span: 8 },
      componentProps: {
        showSearch: true,
        options: langOptions,
      },
    },
    {
      field: 'deployEnv',
      label: '部署环境',
      component: 'Select',
      required: true,
      defaultValue: 'dev',
      colProps: { span: 8 },
      componentProps: {
        options: [
          { label: 'dev | 开发', value: 'dev' },
          { label: 'test | 测试', value: 'test' },
          { label: 'stage | 预发布', value: 'stage' },
          { label: 'uat | UAT', value: 'uat' },
          { label: 'pre | 灰度', value: 'pre' },
          { label: 'prod | 生产', value: 'prod' },
        ],
        onChange: (val: any) => {
          if (callbacks?.isInitializing?.()) return;
          callbacks?.onDeployEnvChange?.(val);
        },
      },
    },
    {
      field: 'deployType',
      label: '部署类型',
      component: 'Select',
      required: true,
      defaultValue: 'bin',
      colProps: { span: 8 },
      componentProps: {
        options: [
          { label: '主机', value: 'bin' },
          { label: 'docker', value: 'docker' },
          { label: 'k8s', value: 'k8s' },
        ],
        onChange: (val: any) => {
          if (callbacks?.isInitializing?.()) return;
          callbacks?.onDeployTypeChange?.(val);
        },
      },
    },
    {
      field: 'enableDelete',
      label: '安全防护锁',
      component: 'Switch',
      defaultValue: 2,
      colProps: { span: 8 },
      componentProps: {
        checkedValue: 1,
        unCheckedValue: 2,
        checkedChildren: '允许删除',
        unCheckedChildren: '禁止删除 (默认)',
      },
      helpMessage: ['开启后允许删除操作，禁用时阻止删除'],
    },
    {
      field: 'targetHosts',
      label: '目标主机',
      component: 'ApiSelect',
      ifShow: ({ values }) => values.deployType === 'bin' || values.deployType === 'docker',
      colProps: { span: 24 },
      componentProps: ({ formModel }) => ({
        api: async (params: any) => {
          const res: any = await getResourceEcsList({ pageSize: 100, ...params });
          if (res && res.items) {
            res.items.forEach((item: any) => {
              const ip = item.PrivateIpAddress?.[0] || item.ip || item.value || '无私网IP';
              item.titleWithIp = `${item.title || item.InstanceName || item.label || '主机'} (${ip})`;
              item.submitIpValue = ip;
            });
          }
          return res;
        },
        mode: 'multiple',
        labelField: 'titleWithIp',
        valueField: 'submitIpValue',
        resultField: 'items',
        showSearch: true,
        optionFilterProp: 'label',
        placeholder: '请选择目标主机 (支持按名称或IP搜索，可多选)',
        onChange: (val: any) => {
          if (callbacks?.isInitializing?.()) return;
          callbacks?.onTargetHostsChange?.(val, formModel);
        },
      }),
    },
    {
      field: 'logPath',
      label: '日志文件路径',
      component: 'Input',
      ifShow: ({ values }) => values.deployType === 'bin',
      colProps: { span: 24 },
      helpMessage: ['二进制进程的日志绝对路径，用于 Agent 服务端实时拉取展示'],
      componentProps: {
        placeholder: '例如: /data/logs/app/app.log 或 /var/log/syslog',
      },
    },
    {
      field: 'containerName',
      label: '容器名称',
      component: 'Input',
      ifShow: ({ values }) => values.deployType === 'docker',
      colProps: { span: 24 },
      helpMessage: ['宿主机上的 Docker 容器名或容器 ID'],
      componentProps: {
        placeholder: '例如: my-service-app',
      },
    },
    {
      field: 'k8sCluster',
      label: '目标集群',
      component: 'ApiSelect',
      ifShow: ({ values }) => values.deployType === 'k8s',
      colProps: { span: 24 },
      componentProps: ({ formModel }) => ({
        api: async (params: any) => {
          const res: any = await getK8sClusterList({ pageSize: 100, ...params });
          if (res && res.items) {
            res.items.forEach((item: any) => {
              item.labelWithZh = `${item.nameZh || item.name} (${item.name})`;
            });
          }
          return res;
        },
        mode: 'multiple',
        labelField: 'labelWithZh',
        valueField: 'name',
        resultField: 'items',
        showSearch: true,
        optionFilterProp: 'label',
        placeholder: '请选择 K8s 目标集群 (支持搜索，可多选)',
        onChange: (val: any) => {
          if (callbacks?.isInitializing?.()) return;
          callbacks?.onClusterChange?.(val, formModel);
        },
      }),
    },
    {
      field: 'pipelineScript',
      label: '',
      component: 'Input',
      colProps: { span: 24 },
      slot: 'pipelineScriptSlot',
    },
  ];
}
