import { BasicColumn, FormSchema } from '@/components/Table';
import { h } from 'vue';
import { Tag } from 'ant-design-vue';
import { getJenkinsPipelineList, getJobProjectOptions } from '@/api/cicd';
import { getCodeGitServerList } from '@/api/code/server';
import { getCodeGitRepoList, getRepoBranches } from '@/api/code/repo';
import { getResourceEcsList, getK8sClusterList } from '@/api/demo/system';
import dayjs from 'dayjs';

export const columns: BasicColumn[] = [
  {
    title: '服务名',
    dataIndex: 'name',
    key: 'name',
    width: 350,
    ellipsis: true,
  },
  {
    title: '所属项目',
    dataIndex: 'projectName',
    key: 'projectName',
    width: 110,
    customRender: ({ record }) => {
      const val = record.projectName || record.folder;
      if (!val) return h('span', { class: 'text-gray-400 text-xs italic' }, '/');
      return h(Tag, { color: 'cyan', class: 'font-semibold' }, () => `${val}`);
    },
  },
  {
    title: '语言',
    dataIndex: 'lang',
    key: 'lang',
    width: 85,
    customRender: ({ text }) => {
      const lang = text || 'Java';
      const colorMap: Record<string, string> = {
        Java: 'warning',
        'Vue/TS': 'success',
        Go: 'processing',
        Python: 'purple',
        Shell: 'cyan',
      };
      return h(Tag, { color: colorMap[lang] || 'default', class: 'font-semibold' }, () => lang);
    },
  },
  {
    title: '部署环境',
    dataIndex: 'deployEnv',
    key: 'deployEnv',
    width: 100,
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
    customRender: ({ text }) => {
      const env = text || '';
      if (!env) return h('span', { class: 'text-gray-400 text-xs italic' }, '-');
      const colorMap: Record<string, string> = {
        dev: 'processing',
        test: 'warning',
        stage: 'gold',
        uat: 'purple',
        pre: 'cyan',
        prod: 'success',
      };
      return h(Tag, { color: colorMap[env] || 'default', class: 'font-semibold' }, () => env);
    },
  },
  {
    title: '部署类型',
    dataIndex: 'deployType',
    key: 'deployType',
    width: 100,
    customRender: ({ record }) => {
      const type = (record?.deployType || 'bin').toLowerCase();
      const label = type === 'k8s' ? 'k8s' : type === 'docker' ? 'docker' : '主机';
      return h(
        Tag,
        { color: 'default', class: 'font-medium rounded px-2 text-gray-700 dark:text-gray-200' },
        () => label,
      );
    },
  },
  {
    title: '代码仓库',
    dataIndex: 'gitRepo',
    key: 'gitRepo',
    minWidth: 220,
    align: 'left',
    ellipsis: true,
    customRender: ({ text }) => {
      if (!text) return h('span', { class: 'text-gray-400 text-xs italic' }, '-');
      return text;
    },
  },
  {
    title: '最后构建分支',
    dataIndex: 'gitBranch',
    key: 'gitBranch',
    width: 130,
    customRender: ({ text }) => {
      const branch = text || 'main';
      return h(Tag, { color: 'default' }, () => `${branch}`);
    },
  },
  {
    title: '最后构建号',
    dataIndex: 'count',
    key: 'count',
    width: 110,
    customRender: ({ text }) => {
      if (!text) return h('span', { class: 'text-gray-400 text-xs italic' }, '暂无构建');
      return h(Tag, { color: 'default' }, () => `#${text}`);
    },
  },
  {
    title: '构建状态',
    dataIndex: 'status',
    key: 'status',
    width: 105,
    customRender: ({ text }) => {
      const status = text || 'NOT_BUILT';
      const colorMap: Record<string, string> = {
        SUCCESS: 'success',
        FAILURE: 'error',
        BUILDING: 'processing',
        ABORTED: 'warning',
        NOT_BUILT: 'default',
      };
      return h(
        Tag,
        {
          color: colorMap[status] || 'default',
          class: status === 'BUILDING' ? 'animate-pulse font-semibold' : 'font-semibold',
        },
        () => status,
      );
    },
  },
  {
    title: '构建时间',
    dataIndex: 'lastBuildTime',
    format: (text) => {
      return text ? dayjs(text).format('YYYY-MM-DD HH:mm:ss') : '-';
    },
    width: 170,
  },
  {
    title: '构建人',
    dataIndex: 'createUserName',
    key: 'createUserName',
    width: 110,
    align: 'center',
    customRender: ({ text }) => {
      if (!text) return h('span', { class: 'text-gray-400 text-xs italic' }, '-');
      return h(Tag, { color: 'default' }, () => text);
    },
  },
];

export const searchFormSchema: FormSchema[] = [
  {
    field: 'instanceId',
    label: 'Jenkins 实例',
    component: 'Select',
    required: true,
    colProps: { span: 6 },
    componentProps: {
      placeholder: '请选择 Jenkins 实例',
    },
  },
  {
    field: 'name',
    label: '服务名',
    component: 'Input',
    colProps: { span: 5 },
    componentProps: {
      placeholder: '模糊搜索服务名称',
      allowClear: true,
    },
  },
  {
    field: 'projectName',
    label: '项目名称',
    component: 'ApiSelect',
    colProps: { span: 5 },
    componentProps: ({ formActionType }) => ({
      api: async () => {
        try {
          const res: any = await getJobProjectOptions();
          const list: string[] = res?.projects || res?.result?.projects || [];
          return list.map((item: string) => ({ label: item, value: item }));
        } catch (e) {
          console.error('[getJobProjectOptions error]', e);
          return [];
        }
      },

      labelField: 'label',
      valueField: 'value',
      placeholder: '选择项目空间',
      showSearch: true,
      allowClear: true,
      optionFilterProp: 'label',
      onChange: () => {
        if (formActionType && formActionType.submit) {
          formActionType.submit();
        }
      },
    }),
  },
  {
    field: 'status',
    label: '构建状态',
    component: 'Select',
    colProps: { span: 4 },
    componentProps: ({ formActionType }) => ({
      placeholder: '状态筛选',
      allowClear: true,
      options: [
        { label: '全部', value: '' },
        { label: 'SUCCESS (成功)', value: 'SUCCESS' },
        { label: 'FAILURE (失败)', value: 'FAILURE' },
        { label: 'BUILDING (构建中)', value: 'BUILDING' },
        { label: 'ABORTED (中断)', value: 'ABORTED' },
        { label: 'NOT_BUILT (未构建)', value: 'NOT_BUILT' },
      ],
      onChange: () => {
        if (formActionType && formActionType.submit) {
          formActionType.submit();
        }
      },
    }),
  },
  {
    field: 'deployEnv',
    label: '部署环境',
    component: 'Select',
    colProps: { span: 4 },
    componentProps: ({ formActionType }) => ({
      placeholder: '选择部署环境',
      allowClear: true,
      options: [
        { label: 'dev | 开发环境', value: 'dev' },
        { label: 'test | 测试环境', value: 'test' },
        { label: 'stage | 预发环境', value: 'stage' },
        { label: 'uat | 验收环境', value: 'uat' },
        { label: 'pre | 预生产环境', value: 'pre' },
        { label: 'prod | 生产环境', value: 'prod' },
      ],
      onChange: () => {
        if (formActionType && formActionType.submit) {
          formActionType.submit();
        }
      },
    }),
  },
  {
    field: 'gitRepo',
    label: 'git地址',
    component: 'Input',
    colProps: { span: 6 },
    componentProps: {
      placeholder: 'git 仓库模糊搜索',
      allowClear: true,
    },
  },
  {
    field: 'lang',
    label: '语言',
    component: 'Select',
    colProps: { span: 5 },
    componentProps: {
      placeholder: '技术语言栈',
      allowClear: true,
      options: [
        { label: 'Java', value: 'Java' },
        { label: 'Vue/TS', value: 'Vue/TS' },
        { label: 'Go', value: 'Go' },
        { label: 'Python', value: 'Python' },
        { label: 'Shell', value: 'Shell' },
      ],
    },
  },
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
      label: '项目名称',
      component: 'Input',
      helpMessage: 'Jenkins 下会基于该名称创建目录/Folder（若不填写则在根目录创建）',
      colProps: { span: 8 },
      componentProps: {
        placeholder: 'Git Group 名',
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
        options: [
          { label: 'Java', value: 'Java' },
          { label: 'Vue/TS', value: 'Vue/TS' },
          { label: 'Go', value: 'Go' },
          { label: 'Python', value: 'Python' },
          { label: 'Shell', value: 'Shell' },
        ],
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
