<template>
  <div>
    <BasicTable @register="registerTable" @fetch-success="onFetchSuccess">
      <template #toolbar>
        <a-button type="primary" @click="handleCreate" v-auth="'POST:/api/system/createMenu'">新增菜单</a-button>
      </template>
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'action'">
          <TableAction :actions="[
            {
              icon: 'clarity:note-edit-line',
              label: '编辑',
              onClick: handleEdit.bind(null, record),
              auth: 'POST:/api/system/updateMenu'
            },
            {
              icon: 'ant-design:delete-outlined',
              label: '删除',
              color: 'error',
              popConfirm: {
                title: '是否确认删除',
                placement: 'left',
                confirm: handleDelete.bind(null, record),
              },
              auth: 'DELETE:/api/system/deleteMenu/:id'
            },
          ]" />
        </template>
      </template>
    </BasicTable>
    <MenuDrawer @register="registerDrawer" @success="handleSuccess" />
  </div>
</template>
<script lang="ts">
import { defineComponent, nextTick } from 'vue';

import { BasicTable, useTable, TableAction } from '@/components/Table';
import { deleteMenu, getMenuList } from '@/api/demo/system';

import { useDrawer } from '@/components/Drawer';
import MenuDrawer from './MenuDrawer.vue';

import { columns, searchFormSchema } from './menu.data';
import { useMessage } from '@/hooks/web/useMessage';
import { searchTree } from '@/utils/helper/treeHelper';

export default defineComponent({
  name: 'MenuManagement',
  components: { BasicTable, MenuDrawer, TableAction },
  setup() {
    const [registerDrawer, { openDrawer }] = useDrawer();
    let searching = false;
    const [registerTable, { reload, expandAll, collapseAll }] = useTable({
      title: '菜单列表',
      // 接口一次返回整棵树，搜索在页面上完成
      api: async ({ name, status }: any = {}) => {
        const keyword = (name || '').trim().toLowerCase();
        searching = !!(keyword || status);
        const list: any = await getMenuList();
        if (!searching) return list;
        return searchTree(
            list || [],
            (item: any) =>
              `${item.title} ${item.name} ${item.path}`.toLowerCase().includes(keyword),
            (item: any) => !status || String(item.status) === status,
          );
      },
      columns,
      formConfig: {
        labelWidth: 120,
        schemas: searchFormSchema,
      },
      isTreeTable: true,
      pagination: false,
      striped: false,
      useSearchForm: true,
      showTableSetting: true,
      bordered: true,
      showIndexColumn: false,
      expandRowByClick: true,
      canResize: false,
      actionColumn: {
        width: 120,
        title: '操作',
        dataIndex: 'action',
      },
    });

    function handleCreate() {
      openDrawer(true, {
        isUpdate: false,
      });
    }

    function handleEdit(record: Recordable) {
      openDrawer(true, {
        record,
        isUpdate: true,
      });
    }

    function handleDelete(record: Recordable) {
      console.log(record);
      const { createMessage } = useMessage();
      deleteMenu(record.id).then(() => {
        createMessage.success('删除成功');
        reload()
      }).catch(() => {
        createMessage.error('删除失败');
      });

    }

    function handleSuccess() {
      reload();
    }

    function onFetchSuccess() {
      // 搜索结果可能在下级，直接展开
      nextTick(searching ? expandAll : collapseAll);
    }

    return {
      registerTable,
      registerDrawer,
      handleCreate,
      handleEdit,
      handleDelete,
      handleSuccess,
      onFetchSuccess,
    };
  },
});
</script>
