<template>
  <div :class="[prefixCls, getAlign]" @click="onCellClick">
    <template v-for="(action, index) in getActions" :key="`${index}-${action.label}`">
      <Tooltip v-if="action.tooltip" v-bind="getTooltip(action.tooltip)">
        <PopConfirmButton v-bind="omit(action, 'icon', 'tooltip')">
          <template v-if="action.label">{{ action.label }}</template>
          <Icon v-else :icon="action.icon" />
        </PopConfirmButton>
      </Tooltip>
      <PopConfirmButton v-else v-bind="omit(action, 'icon')">
        <template v-if="action.label">{{ action.label }}</template>
        <Icon v-else :icon="action.icon" />
      </PopConfirmButton>
      <Divider
        type="vertical"
        class="action-divider"
        v-if="divider && (index < getActions.length - 1 || getMoreActions.length > 0)"
      />
    </template>
    <Dropdown v-if="getMoreActions.length > 0" :trigger="['hover', 'click']" placement="bottomRight">
      <slot name="more">
        <a-button type="link" size="small" @click.stop>更多</a-button>
      </slot>
      <template #overlay>
        <Menu>
          <MenuItem
            v-for="(action, index) in getMoreActions"
            :key="`${index}-${getText(action)}`"
            :disabled="!!action.disabled"
            :danger="action.color === 'error'"
            :title="isString(action.tooltip) ? action.tooltip : ''"
            @click="handleMore(action)"
          >
            <Icon v-if="action.icon" :icon="action.icon" class="mr-2" />
            <span>{{ getText(action) }}</span>
          </MenuItem>
        </Menu>
      </template>
    </Dropdown>
  </div>
</template>
<script lang="ts" setup>
  import { PropType, computed, toRaw, unref } from 'vue';
  import { Divider, Dropdown, Menu, MenuItem, Tooltip, TooltipProps } from 'ant-design-vue';
  import Icon from '@/components/Icon/Icon.vue';
  import { ActionItem, TableActionType } from '@/components/Table';
  import { PopConfirmButton } from '@/components/Button';
  import { useDesign } from '@/hooks/web/useDesign';
  import { useTableContext } from '../hooks/useTableContext';
  import { useMessage } from '@/hooks/web/useMessage';
  import { usePermission } from '@/hooks/web/usePermission';
  import { isBoolean, isFunction, isString } from '@/utils/is';
  import { propTypes } from '@/utils/propTypes';
  import { ACTION_COLUMN_FLAG } from '../const';
  import { omit } from 'lodash-es';

  defineOptions({ name: 'TableAction' });

  const props = defineProps({
    actions: {
      type: Array as PropType<ActionItem[]>,
      default: null,
    },
    dropDownActions: {
      type: Array as PropType<ActionItem[]>,
      default: null,
    },
    divider: propTypes.bool.def(true),
    outside: propTypes.bool,
    stopButtonPropagation: propTypes.bool.def(false),
    /** 一行最多直接显示的操作数，其余收进“更多” */
    maxVisible: propTypes.number.def(2),
  });

  const { prefixCls } = useDesign('basic-table-action');
  let table: Partial<TableActionType> = {};
  if (!props.outside) {
    table = useTableContext();
  }

  const { hasPermission } = usePermission();
  const { createConfirm } = useMessage();
  function isIfShow(action: ActionItem): boolean {
    const ifShow = action.ifShow;

    let isIfShow = true;

    if (isBoolean(ifShow)) {
      isIfShow = ifShow;
    }
    if (isFunction(ifShow)) {
      isIfShow = ifShow(action);
    }
    return isIfShow;
  }

  const getAllActions = computed(() =>
    [...(toRaw(props.actions) || []), ...(toRaw(props.dropDownActions) || [])].filter(
      (action) => hasPermission(action.auth) && isIfShow(action),
    ),
  );

  const getActions = computed(() => {
    return getAllActions.value.slice(0, props.maxVisible).map((action) => {
      const { popConfirm } = action;
      return {
        getPopupContainer: () => unref((table as any)?.wrapRef) ?? document.body,
        type: 'link' as const,
        size: 'small' as const,
        ...action,
        ...(popConfirm || {}),
        onConfirm: popConfirm?.confirm,
        onCancel: popConfirm?.cancel,
        enable: !!popConfirm,
      };
    });
  });

  const getMoreActions = computed(() => getAllActions.value.slice(props.maxVisible));

  function getText(action: ActionItem) {
    return action.label || (isString(action.tooltip) ? action.tooltip : '');
  }

  // 菜单点击后会收起，气泡确认框没有位置可依附，所以用对话框确认
  function handleMore(action: ActionItem) {
    const { popConfirm } = action;
    if (!popConfirm) {
      action.onClick?.();
      return;
    }
    createConfirm({
      iconType: 'warning',
      title: popConfirm.title,
      content: '',
      okText: popConfirm.okText,
      cancelText: popConfirm.cancelText,
      okButtonProps: { danger: action.color === 'error' },
      // 失败时请求层已经提示过，这里直接关闭
      onOk: () => Promise.resolve(popConfirm.confirm?.()).catch(() => {}),
      onCancel: popConfirm.cancel,
    });
  }

  const getAlign = computed(() => {
    const columns = (table as TableActionType)?.getColumns?.() || [];
    const actionColumn = columns.find((item) => item.flag === ACTION_COLUMN_FLAG);
    return actionColumn?.align ?? 'left';
  });

  function getTooltip(data: string | TooltipProps): TooltipProps {
    return {
      getPopupContainer: () => unref((table as any)?.wrapRef) ?? document.body,
      placement: 'bottom',
      ...(isString(data) ? { title: data } : data),
    };
  }

  function onCellClick(e: MouseEvent) {
    if (!props.stopButtonPropagation) return;
    const path = e.composedPath() as HTMLElement[];
    const isInButton = path.find((ele) => {
      return ele.tagName?.toUpperCase() === 'BUTTON';
    });
    isInButton && e.stopPropagation();
  }
</script>
<style lang="less">
  @prefix-cls: ~'@{namespace}-basic-table-action';

  .@{prefix-cls} {
    display: flex;
    align-items: center;

    .action-divider {
      display: table;
    }

    &.left {
      justify-content: flex-start;
    }

    &.center {
      justify-content: center;
    }

    &.right {
      justify-content: flex-end;
    }

    button {
      display: flex;
      align-items: center;

      span {
        margin-left: 0 !important;
      }
    }

    button.ant-btn-circle {
      span {
        margin: auto !important;
      }
    }

    .ant-divider,
    .ant-divider-vertical {
      margin: 0 2px;
    }
  }
</style>
