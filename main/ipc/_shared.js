const { generateOrderNo } = require('../utils/orderNo');

const PurchaseStatus = {
  PENDING: '待到货',
  PARTIAL: '部分到货',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
};

const ProductionStatus = {
  PENDING: '待领料',
  IN_PROGRESS: '生产中',
  COMPLETED: '已完工',
  CANCELLED: '已取消'
};

const SalesStatus = {
  PENDING_PICK: '待备货',
  WAITING_PRODUCTION: '待生产',
  PREPARING: '备货中',
  READY: '待发货',
  SHIPPED: '已发货',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
};

function toNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function assertPositiveQuantity(value, message = '数量必须大于 0') {
  if (toNumber(value) <= 0) {
    throw new Error(message);
  }
}

function ensureMaterialExists(db, materialId) {
  const material = db
    .prepare('SELECT id, name, spec, unit, safety_stock FROM materials WHERE id = ?')
    .get(materialId);
  if (!material) {
    throw new Error('物料不存在');
  }
  return material;
}

function ensureProductExists(db, productId) {
  const product = db
    .prepare('SELECT id, name, spec, unit, safety_stock FROM products WHERE id = ?')
    .get(productId);
  if (!product) {
    throw new Error('产品不存在');
  }
  return product;
}

function ensureMaterialInventory(db, materialId) {
  const material = ensureMaterialExists(db, materialId);
  let inventory = db.prepare('SELECT * FROM inventory WHERE material_id = ?').get(materialId);
  if (!inventory) {
    db.prepare(
      'INSERT INTO inventory (material_id, current_qty, safety_stock) VALUES (?, 0, ?)'
    ).run(materialId, toNumber(material.safety_stock));
    inventory = db.prepare('SELECT * FROM inventory WHERE material_id = ?').get(materialId);
  } else if (toNumber(inventory.safety_stock) !== toNumber(material.safety_stock)) {
    db.prepare('UPDATE inventory SET safety_stock = ? WHERE material_id = ?').run(
      toNumber(material.safety_stock),
      materialId
    );
    inventory = { ...inventory, safety_stock: toNumber(material.safety_stock) };
  }
  return inventory;
}

function ensureProductInventory(db, productId) {
  const product = ensureProductExists(db, productId);
  let inventory = db.prepare('SELECT * FROM product_inventory WHERE product_id = ?').get(productId);
  if (!inventory) {
    db.prepare(
      'INSERT INTO product_inventory (product_id, current_qty, safety_stock, locked_qty) VALUES (?, 0, ?, 0)'
    ).run(productId, toNumber(product.safety_stock));
    inventory = db.prepare('SELECT * FROM product_inventory WHERE product_id = ?').get(productId);
  } else {
    const nextSafetyStock = toNumber(product.safety_stock);
    const nextLockedQty = toNumber(inventory.locked_qty);
    if (
      toNumber(inventory.safety_stock) !== nextSafetyStock ||
      toNumber(inventory.locked_qty) !== nextLockedQty
    ) {
      db.prepare(
        'UPDATE product_inventory SET safety_stock = ?, locked_qty = ? WHERE product_id = ?'
      ).run(nextSafetyStock, nextLockedQty, productId);
      inventory = {
        ...inventory,
        safety_stock: nextSafetyStock,
        locked_qty: nextLockedQty
      };
    }
  }
  return inventory;
}

function changeMaterialInventory(db, params) {
  const {
    materialId,
    materialName,
    quantity,
    changeType,
    relatedOrderNo = '',
    relatedOrderType = '',
    remark = ''
  } = params;
  const inventory = ensureMaterialInventory(db, materialId);
  const beforeQty = toNumber(inventory.current_qty);
  const delta = toNumber(quantity);
  const afterQty = beforeQty + delta;

  db.prepare(
    `UPDATE inventory
     SET current_qty = ?, last_updated = datetime('now','localtime')
     WHERE material_id = ?`
  ).run(afterQty, materialId);

  db.prepare(
    `INSERT INTO inventory_records (
      material_id, material_name, change_type, quantity, before_qty, after_qty,
      related_order_no, related_order_type, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    materialId,
    materialName,
    changeType,
    delta,
    beforeQty,
    afterQty,
    relatedOrderNo,
    relatedOrderType,
    remark
  );

  return { beforeQty, afterQty };
}

function changeProductInventory(db, params) {
  const {
    productId,
    productName,
    quantity,
    changeType,
    relatedOrderNo = '',
    relatedOrderType = '',
    remark = ''
  } = params;
  const inventory = ensureProductInventory(db, productId);
  const beforeQty = toNumber(inventory.current_qty);
  const delta = toNumber(quantity);
  const afterQty = beforeQty + delta;

  db.prepare(
    `UPDATE product_inventory
     SET current_qty = ?, last_updated = datetime('now','localtime')
     WHERE product_id = ?`
  ).run(afterQty, productId);

  db.prepare(
    `INSERT INTO product_inventory_records (
      product_id, product_name, change_type, quantity, before_qty, after_qty,
      related_order_no, related_order_type, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    productId,
    productName,
    changeType,
    delta,
    beforeQty,
    afterQty,
    relatedOrderNo,
    relatedOrderType,
    remark
  );

  return { beforeQty, afterQty };
}

function reserveProductInventory(db, productId, quantity) {
  assertPositiveQuantity(quantity, '锁定数量必须大于 0');
  const inventory = ensureProductInventory(db, productId);
  const currentQty = toNumber(inventory.current_qty);
  const lockedQty = toNumber(inventory.locked_qty);
  const availableQty = Math.max(currentQty - lockedQty, 0);
  const reservedQty = Math.min(toNumber(quantity), availableQty);
  if (reservedQty > 0) {
    db.prepare(
      `UPDATE product_inventory
       SET locked_qty = ?, last_updated = datetime('now','localtime')
       WHERE product_id = ?`
    ).run(lockedQty + reservedQty, productId);
  }
  return {
    reservedQty,
    shortageQty: toNumber(quantity) - reservedQty,
    currentQty,
    lockedQty: lockedQty + reservedQty
  };
}

function releaseProductReservation(db, productId, quantity) {
  if (toNumber(quantity) <= 0) return 0;
  const inventory = ensureProductInventory(db, productId);
  const lockedQty = toNumber(inventory.locked_qty);
  const releaseQty = Math.min(lockedQty, toNumber(quantity));
  if (releaseQty > 0) {
    db.prepare(
      `UPDATE product_inventory
       SET locked_qty = ?, last_updated = datetime('now','localtime')
       WHERE product_id = ?`
    ).run(lockedQty - releaseQty, productId);
  }
  return releaseQty;
}

function consumeProductInventory(db, params) {
  const {
    productId,
    productName,
    quantity,
    reservedQtyToRelease = undefined,
    changeType,
    relatedOrderNo = '',
    relatedOrderType = '',
    remark = ''
  } = params;
  assertPositiveQuantity(quantity, '出库数量必须大于 0');
  const inventory = ensureProductInventory(db, productId);
  const currentQty = toNumber(inventory.current_qty);
  const lockedQty = toNumber(inventory.locked_qty);
  const consumeQty = toNumber(quantity);
  const plannedReleaseQty =
    reservedQtyToRelease === undefined ? consumeQty : toNumber(reservedQtyToRelease);
  const releaseLockedQty = Math.min(lockedQty, plannedReleaseQty);
  const afterQty = currentQty - consumeQty;

  db.prepare(
    `UPDATE product_inventory
     SET current_qty = ?, locked_qty = ?, last_updated = datetime('now','localtime')
     WHERE product_id = ?`
  ).run(afterQty, lockedQty - releaseLockedQty, productId);

  db.prepare(
    `INSERT INTO product_inventory_records (
      product_id, product_name, change_type, quantity, before_qty, after_qty,
      related_order_no, related_order_type, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    productId,
    productName,
    changeType,
    -consumeQty,
    currentQty,
    afterQty,
    relatedOrderNo,
    relatedOrderType,
    remark
  );

  return {
    beforeQty: currentQty,
    afterQty,
    releasedLockedQty: releaseLockedQty
  };
}

function findActiveBomId(db, productId) {
  const bom = db.prepare(
    `SELECT id
     FROM bom
     WHERE product_id = ? AND status = '启用'
     ORDER BY version DESC, id DESC
     LIMIT 1`
  ).get(productId);
  return bom ? bom.id : null;
}

function createWorkOrder(db, params) {
  const {
    productId,
    quantity,
    bomId = undefined,
    remark = '',
    status = ProductionStatus.PENDING,
    relatedSalesOrderId = null,
    requireBom = false
  } = params;
  assertPositiveQuantity(quantity, '工单数量必须大于 0');

  const product = ensureProductExists(db, productId);
  const resolvedBomId = bomId === undefined ? findActiveBomId(db, productId) : bomId;
  if (requireBom && !resolvedBomId) {
    throw new Error(`产品 ${product.name} 缺少启用中的 BOM，无法自动创建生产工单`);
  }

  const orderNo = generateOrderNo('WO');
  const result = db.prepare(
    `INSERT INTO work_orders (
      order_no, product_id, product_name, quantity, bom_id, status, remark, related_sales_order_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    orderNo,
    productId,
    product.name,
    toNumber(quantity),
    resolvedBomId || null,
    status,
    remark,
    relatedSalesOrderId || null
  );

  const orderId = Number(result.lastInsertRowid);
  if (resolvedBomId) {
    const bomItems = db.prepare('SELECT * FROM bom_items WHERE bom_id = ?').all(resolvedBomId);
    const insertMaterial = db.prepare(
      `INSERT INTO work_order_materials (
        order_id, material_id, material_name, required_qty, unit
      ) VALUES (?, ?, ?, ?, ?)`
    );
    for (const item of bomItems) {
      const material = ensureMaterialExists(db, item.material_id);
      insertMaterial.run(
        orderId,
        item.material_id,
        material.name,
        toNumber(item.quantity) * toNumber(quantity),
        material.unit
      );
    }
  }

  return { id: orderId, orderNo, bomId: resolvedBomId || null };
}

function cancelWorkOrder(db, orderId, reason = '工单取消') {
  const order = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(orderId);
  if (!order) {
    throw new Error('工单不存在');
  }
  if (order.status === ProductionStatus.CANCELLED || order.status === ProductionStatus.COMPLETED) {
    return order;
  }

  const pickings = db.prepare('SELECT * FROM material_picking WHERE order_id = ?').all(orderId);
  for (const picking of pickings) {
    const material = ensureMaterialExists(db, picking.material_id);
    changeMaterialInventory(db, {
      materialId: picking.material_id,
      materialName: material.name,
      quantity: toNumber(picking.quantity),
      changeType: '退料入库',
      relatedOrderNo: order.order_no,
      relatedOrderType: '生产工单',
      remark: reason
    });
  }

  db.prepare('UPDATE work_order_materials SET actual_qty = 0 WHERE order_id = ?').run(orderId);
  db.prepare(
    `UPDATE work_orders
     SET status = ?, remark = CASE
       WHEN ? = '' THEN remark
       WHEN remark = '' THEN ?
       ELSE remark || '；' || ?
     END
     WHERE id = ?`
  ).run(ProductionStatus.CANCELLED, reason, reason, reason, orderId);

  return order;
}

function syncSalesOrderStatusFromWorkOrders(db, salesOrderId) {
  const salesOrder = db.prepare('SELECT id, status FROM sales_orders WHERE id = ?').get(salesOrderId);
  if (!salesOrder) return null;
  if ([SalesStatus.CANCELLED, SalesStatus.COMPLETED, SalesStatus.SHIPPED].includes(salesOrder.status)) {
    return salesOrder.status;
  }

  const linkedWorkOrders = db
    .prepare('SELECT status FROM work_orders WHERE related_sales_order_id = ?')
    .all(salesOrderId);
  const activeWorkOrders = linkedWorkOrders.filter(
    (order) => order.status !== ProductionStatus.CANCELLED
  );

  if (!activeWorkOrders.length) {
    return salesOrder.status;
  }

  const hasUnfinished = activeWorkOrders.some(
    (order) => order.status !== ProductionStatus.COMPLETED
  );
  const nextStatus = hasUnfinished ? SalesStatus.WAITING_PRODUCTION : SalesStatus.PENDING_PICK;

  if (salesOrder.status !== nextStatus) {
    db.prepare('UPDATE sales_orders SET status = ? WHERE id = ?').run(nextStatus, salesOrderId);
  }
  return nextStatus;
}

module.exports = {
  PurchaseStatus,
  ProductionStatus,
  SalesStatus,
  assertPositiveQuantity,
  cancelWorkOrder,
  changeMaterialInventory,
  changeProductInventory,
  consumeProductInventory,
  createWorkOrder,
  ensureMaterialExists,
  ensureMaterialInventory,
  ensureProductExists,
  ensureProductInventory,
  releaseProductReservation,
  reserveProductInventory,
  syncSalesOrderStatusFromWorkOrders,
  toNumber
};
