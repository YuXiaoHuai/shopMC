import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', redirect: '/dashboard' },
  {
    path: '/dashboard',
    component: () => import('../views/Dashboard.vue'),
    meta: { title: '首页' }
  },
  // 基础数据
  {
    path: '/master/materials',
    component: () => import('../views/master/Materials.vue'),
    meta: { title: '原材料管理' }
  },
  {
    path: '/master/products',
    component: () => import('../views/master/Products.vue'),
    meta: { title: '产品管理' }
  },
  {
    path: '/master/bom',
    component: () => import('../views/master/BOM.vue'),
    meta: { title: 'BOM管理' }
  },
  {
    path: '/master/suppliers',
    component: () => import('../views/master/Suppliers.vue'),
    meta: { title: '供应商管理' }
  },
  {
    path: '/master/customers',
    component: () => import('../views/master/Customers.vue'),
    meta: { title: '客户管理' }
  },
  // 采购管理
  {
    path: '/purchase/list',
    component: () => import('../views/purchase/PurchaseList.vue'),
    meta: { title: '采购单列表' }
  },
  {
    path: '/purchase/edit/:id',
    component: () => import('../views/purchase/PurchaseForm.vue'),
    meta: { title: '编辑采购单' }
  },
  // 生产管理
  {
    path: '/production/list',
    component: () => import('../views/production/ProductionList.vue'),
    meta: { title: '生产工单列表' }
  },
  // 销售管理
  {
    path: '/sales/list',
    component: () => import('../views/sales/SalesList.vue'),
    meta: { title: '销售单列表' }
  },
  // 库存管理
  {
    path: '/inventory/stock',
    component: () => import('../views/inventory/StockQuery.vue'),
    meta: { title: '库存查询' }
  },
  {
    path: '/inventory/records',
    component: () => import('../views/inventory/StockRecords.vue'),
    meta: { title: '出入库记录' }
  },
  {
    path: '/inventory/alerts',
    component: () => import('../views/inventory/StockAlerts.vue'),
    meta: { title: '库存预警' }
  },
  // 产品库存管理
  {
    path: '/inventory/product-stock',
    component: () => import('../views/inventory/ProductStockQuery.vue'),
    meta: { title: '产品库存查询' }
  },
  {
    path: '/inventory/product-records',
    component: () => import('../views/inventory/ProductStockRecords.vue'),
    meta: { title: '产品出入库记录' }
  },
  {
    path: '/inventory/product-alerts',
    component: () => import('../views/inventory/ProductStockAlerts.vue'),
    meta: { title: '产品库存预警' }
  },
  // 退货管理
  {
    path: '/returns/purchase',
    component: () => import('../views/returns/PurchaseReturns.vue'),
    meta: { title: '采购退货' }
  },
  {
    path: '/returns/sales',
    component: () => import('../views/returns/SalesReturns.vue'),
    meta: { title: '销售退货' }
  },
  // 报表统计
  {
    path: '/reports/inventory',
    component: () => import('../views/reports/InventoryReport.vue'),
    meta: { title: '库存报表' }
  },
  {
    path: '/reports/purchase',
    component: () => import('../views/reports/PurchaseReport.vue'),
    meta: { title: '采购报表' }
  },
  {
    path: '/reports/sales',
    component: () => import('../views/reports/SalesReport.vue'),
    meta: { title: '销售报表' }
  },
  {
    path: '/reports/production',
    component: () => import('../views/reports/ProductionReport.vue'),
    meta: { title: '生产报表' }
  },
  // 系统工具
  {
    path: '/system/migration',
    component: () => import('../views/system/DataMigration.vue'),
    meta: { title: '数据迁移' }
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router
