# 系统设计文档 - 13个需求分析

## 需求总览

| # | 需求 | 优先级 | 复杂度 | 涉及模块 |
|---|------|--------|--------|----------|
| 1 | 头部告警图标功能完善 | P1 | 低 | 前端 |
| 2 | 安全库存预警逻辑完善 | P1 | 低 | 后端+前端 |
| 3 | 生产管理-产品库存模块 | P1 | 高 | 数据库+后端+前端 |
| 4 | 采购选物料带单价 | P1 | 低 | 前端 |
| 5 | 库存管理→原材料库存管理 | P2 | 低 | 前端 |
| 6 | 新增产品库存管理 | P1 | 高 | 数据库+后端+前端 |
| 7 | 生产-销售-库存联动 | P0 | 极高 | 数据库+后端+前端 |
| 8 | 销售单取消归库 | P1 | 中 | 后端 |
| 9 | 采购退货bug修复 | P0 | 低 | 后端 |
| 10 | 销售退货完成报错修复 | P0 | 低 | 后端 |
| 11 | 供应商菜单位置调整 | P2 | 低 | 前端 |
| 12 | 列表展开行功能 | P1 | 中 | 前端 |
| 13 | 库存表列顺序调整 | P2 | 低 | 前端 |

## 详细设计

### 需求1: 头部告警图标功能完善
- 现状: AppHeader.vue 已有告警图标，点击跳转 /inventory/alerts
- 改动: 增加产品库存告警（需求6完成后），点击时弹出下拉面板显示告警列表

### 需求2: 安全库存预警逻辑
- 规则: safety_stock=0 → 不监控; safety_stock>0 && current_qty < safety_stock → 告警
- 后端已有正确逻辑(inventory:alerts)，需确认前端展示正确

### 需求3+6: 产品库存管理（合并设计）

**数据库新增表:**
```sql
-- 产品库存表
CREATE TABLE IF NOT EXISTS product_inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL UNIQUE,
  current_qty REAL NOT NULL DEFAULT 0,
  safety_stock REAL DEFAULT 0,
  last_updated TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (product_id) REFERENCES products(id)
);

-- 产品库存记录表
CREATE TABLE IF NOT EXISTS product_inventory_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  change_type TEXT NOT NULL,
  quantity REAL NOT NULL,
  before_qty REAL NOT NULL,
  after_qty REAL NOT NULL,
  related_order_no TEXT DEFAULT '',
  related_order_type TEXT DEFAULT '',
  operator TEXT DEFAULT '',
  operate_time TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  remark TEXT DEFAULT '',
  FOREIGN KEY (product_id) REFERENCES products(id)
);
```

**products表新增字段:**
```sql
ALTER TABLE products ADD COLUMN safety_stock REAL DEFAULT 0;
```

**后端新增IPC:**
- `productInventory:list` - 查询产品库存列表(支持关键字、低于安全库存筛选)
- `productInventory:get` - 获取单个产品库存
- `productInventory:adjust` - 产品库存调整
- `productInventory:records` - 产品库存变动记录
- `productInventory:alerts` - 产品库存预警列表
- `productInventory:dashboardSummary` - 仪表板汇总

**前端新增页面:**
- `/inventory/product-stock` → ProductStockQuery.vue (产品库存查询)
- `/inventory/product-records` → ProductStockRecords.vue (产品出入库记录)
- `/inventory/product-alerts` → ProductStockAlerts.vue (产品库存预警)

**菜单调整:**
- "库存管理" → "原材料库存管理"
- 新增"产品库存管理"分组，含：产品库存查询、产品出入库记录、产品库存预警
- 供应商管理移到原材料管理上面

### 需求4: 采购选物料带单价
- 位置: PurchaseList.vue 和 PurchaseForm.vue 的 onCreateMaterialChange / onMaterialChange
- 改动: 选择物料时除了填 unit/name/spec，还要填 price

### 需求7: 生产-销售-库存联动（核心业务流程）

**业务规则:**
1. 创建销售单时，检查产品库存是否充足
2. 库存不足 → 自动创建超额的生产工单，销售单状态设为"待生产"
3. 生产工单完工 → 产品入库，销售单状态改为"待备货"
4. 销售发货 → 产品出库

**数据库新增字段:**
```sql
-- sales_orders 新增字段
ALTER TABLE sales_orders ADD COLUMN auto_work_order_id INTEGER DEFAULT 0;
-- 关联自动生成的生产工单ID

-- work_orders 新增字段
ALTER TABLE work_orders ADD COLUMN related_sales_order_id INTEGER DEFAULT 0;
-- 关联销售单ID
```

**后端改动:**
- `sales:create` - 创建时检查库存，不足则自动创建生产工单
- `production:complete` - 完工时：产品入库 + 更新关联销售单状态
- `sales:ship` - 发货时：产品出库(product_inventory扣减)

### 需求8: 销售单取消归库
- 位置: sales:cancel
- 改动: 取消时检查已发货数量，如已发货则恢复product_inventory
- 仅"待备货"/"待生产"/"已取消"状态可取消，"已发货"/"已完成"不可取消

### 需求9: 采购退货bug修复
- 现状: returns:create 中 `poItem` 校验逻辑有误
- 问题: 当采购单状态不是"已完成"时，可能找不到对应的 poItem
- 修复: 改为只查询已到货(received_qty>0)的明细，不限制采购单状态

### 需求10: 销售退货完成报错修复
- 现状: returns:complete 中销售退货使用了 material_id 字段操作 product
- 问题: return_order_items 表的 material_id 存的是 product_id（SalesReturns.vue 中赋值）
- 修复: 销售退货完成时使用 product_inventory 而不是 inventory

### 需求11: 供应商菜单位置
- AppSidebar.vue: 将供应商管理从基础数据children末尾移到原材料管理前面

### 需求12: 列表展开行
- PurchaseList.vue: 使用 el-table 的 type="expand" 展示采购物料明细
- ProductionList.vue: 展开展示物料明细(需求量/已领量)
- SalesList.vue: 展开展示销售产品明细

### 需求13: 库存表列顺序
- StockQuery.vue: 当前库存列移到物料名称列后
- ProductStockQuery.vue: 同样处理

## 依赖关系
```
需求11(菜单调整) ─┐
需求5(改名) ─────┤
需求2(预警逻辑) ─┤
                  ├─→ 需求3+6(产品库存) ──→ 需求1(告警图标)
需求9(bug修复) ──┤                        需求7(联动)
需求10(bug修复) ─┤                        需求8(取消归库)
需求4(单价) ─────┤                        需求12(展开行)
需求13(列顺序) ──┘                        需求13(列顺序)
```

## 实现顺序
1. **Phase 1**: 数据库schema变更(产品库存表+字段)
2. **Phase 2**: 后端IPC(产品库存CRUD、bug修复、联动逻辑)
3. **Phase 3**: 前端页面(产品库存管理、菜单调整)
4. **Phase 4**: 列表展开行、列顺序调整、告警图标
5. **Phase 5**: 联动逻辑前端对接
