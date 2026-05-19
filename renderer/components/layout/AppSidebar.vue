<template>
  <div class="sidebar-wrap" :style="{ width: collapsed ? '64px' : '220px' }">
    <!-- 首页 -->
    <router-link
      to="/dashboard"
      :class="['menu-item', { active: activeMenu === '/dashboard' }]"
    >
      <el-icon><HomeFilled /></el-icon>
      <span v-if="!collapsed">首页</span>
    </router-link>

    <!-- 分组菜单 -->
    <div v-for="group in menuGroups" :key="group.index">
      <div
        :class="['menu-item', 'group-title', { active: isGroupActive(group) }]"
        @click="toggle(group.index)"
      >
        <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:0">
          <el-icon><component :is="group.icon" /></el-icon>
          <span v-if="!collapsed">{{ group.label }}</span>
        </div>
        <el-icon
          v-if="!collapsed"
          class="arrow"
          :class="{ open: openeds.includes(group.index) }"
        >
          <ArrowDown />
        </el-icon>
      </div>
      <transition name="slide">
        <div v-show="openeds.includes(group.index) && !collapsed" class="sub-menu">
          <router-link
            v-for="item in group.children"
            :key="item.path"
            :to="item.path"
            :class="['menu-item', 'sub-item', { active: activeMenu === item.path }]"
          >
            {{ item.label }}
          </router-link>
        </div>
      </transition>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import {
  HomeFilled, Grid, ShoppingCart, SetUp, Sell,
  Box, RefreshLeft, DataAnalysis, FolderOpened, ArrowDown
} from '@element-plus/icons-vue'

defineProps({
  collapsed: Boolean
})

const route = useRoute()
const activeMenu = computed(() => route.path)

const MAX_OPEN = 3
const openeds = ref([])

const menuGroups = [
  {
    index: 'master', label: '基础数据', icon: Grid,
    children: [
      { path: '/master/suppliers', label: '供应商管理' },
      { path: '/master/materials', label: '原材料管理' },
      { path: '/master/products', label: '产品管理' },
      { path: '/master/bom', label: 'BOM管理' },
      { path: '/master/customers', label: '客户管理' }
    ]
  },
  {
    index: 'purchase', label: '采购管理', icon: ShoppingCart,
    children: [
      { path: '/purchase/list', label: '采购单列表' }
    ]
  },
  {
    index: 'production', label: '生产管理', icon: SetUp,
    children: [
      { path: '/production/list', label: '生产工单列表' }
    ]
  },
  {
    index: 'sales', label: '销售管理', icon: Sell,
    children: [
      { path: '/sales/list', label: '销售单列表' }
    ]
  },
  {
    index: 'inventory', label: '原材料库存管理', icon: Box,
    children: [
      { path: '/inventory/stock', label: '库存查询' },
      { path: '/inventory/records', label: '出入库记录' },
      { path: '/inventory/alerts', label: '库存预警' }
    ]
  },
  {
    index: 'productInventory', label: '产品库存管理', icon: Box,
    children: [
      { path: '/inventory/product-stock', label: '产品库存查询' },
      { path: '/inventory/product-records', label: '产品出入库记录' },
      { path: '/inventory/product-alerts', label: '产品库存预警' }
    ]
  },
  {
    index: 'returns', label: '退货管理', icon: RefreshLeft,
    children: [
      { path: '/returns/purchase', label: '采购退货' },
      { path: '/returns/sales', label: '销售退货' }
    ]
  },
  {
    index: 'reports', label: '报表统计', icon: DataAnalysis,
    children: [
      { path: '/reports/inventory', label: '库存报表' },
      { path: '/reports/purchase', label: '采购报表' },
      { path: '/reports/sales', label: '销售报表' },
      { path: '/reports/production', label: '生产报表' }
    ]
  },
  {
    index: 'system', label: '系统工具', icon: FolderOpened,
    children: [
      { path: '/system/migration', label: '数据迁移' }
    ]
  }
]

function toggle(index) {
  const i = openeds.value.indexOf(index)
  if (i >= 0) {
    openeds.value.splice(i, 1)
  } else {
    openeds.value.push(index)
    if (openeds.value.length > MAX_OPEN) {
      openeds.value.shift()
    }
  }
}

function isGroupActive(group) {
  return group.children.some(c => activeMenu.value === c.path)
}
</script>

<style scoped>
.sidebar-wrap {
  background: #001529;
  flex-shrink: 0;
  overflow-y: auto;
  scrollbar-width: none;
}
.sidebar-wrap::-webkit-scrollbar {
  display: none;
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 20px;
  height: 48px;
  color: rgba(255,255,255,0.65);
  text-decoration: none;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 14px;
  user-select: none;
}
.menu-item:hover {
  color: #fff;
  background: rgba(255,255,255,0.08);
}
.menu-item.active {
  color: #fff;
  background: #1890ff;
}
.group-title {
  justify-content: space-between;
}
.sub-item {
  padding-left: 48px;
  height: 40px;
  font-size: 13px;
}
.arrow {
  transition: transform 0.3s;
  font-size: 12px;
  flex-shrink: 0;
}
.arrow.open {
  transform: rotate(180deg);
}
.slide-enter-active,
.slide-leave-active {
  transition: all 0.25s ease;
  overflow: hidden;
}
.slide-enter-from,
.slide-leave-to {
  max-height: 0;
  opacity: 0;
}
.slide-enter-to,
.slide-leave-from {
  max-height: 300px;
  opacity: 1;
}
</style>
