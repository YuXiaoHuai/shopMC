const EPSILON = 1e-6;

function normalizeNumber(value) {
  if (Math.abs(value) < EPSILON) {
    return 0;
  }
  return Number(value);
}

function buildInventoryRemark(remark, currentDelta, lockedDelta) {
  const parts = [];
  if (remark) {
    parts.push(remark);
  }
  if (currentDelta) {
    parts.push(`当前库存${currentDelta > 0 ? '+' : ''}${currentDelta}`);
  }
  if (lockedDelta) {
    parts.push(`锁定库存${lockedDelta > 0 ? '+' : ''}${lockedDelta}`);
  }
  return parts.join('；');
}

function ensureMaterialInventory(db, materialId) {
  const material = db.prepare('SELECT id, name, safety_stock FROM materials WHERE id = ?').get(materialId);
  if (!material) {
    throw new Error('原材料不存在');
  }

  let inventory = db.prepare('SELECT * FROM inventory WHERE material_id = ?').get(materialId);
  if (!inventory) {
    db.prepare(
      'INSERT INTO inventory (material_id, current_qty, locked_qty, safety_stock) VALUES (?, 0, 0, ?)'
    ).run(materialId, material.safety_stock || 0);
    inventory = db.prepare('SELECT * FROM inventory WHERE material_id = ?').get(materialId);
  } else if ((inventory.safety_stock || 0) !== (material.safety_stock || 0)) {
    db.prepare(
      'UPDATE inventory SET safety_stock = ?, last_updated = datetime(\'now\',\'localtime\') WHERE material_id = ?'
    ).run(material.safety_stock || 0, materialId);
    inventory = db.prepare('SELECT * FROM inventory WHERE material_id = ?').get(materialId);
  }

  return inventory;
}

function ensureProductInventory(db, productId) {
  const product = db.prepare('SELECT id, name, safety_stock FROM products WHERE id = ?').get(productId);
  if (!product) {
    throw new Error('产品不存在');
  }

  let inventory = db.prepare('SELECT * FROM product_inventory WHERE product_id = ?').get(productId);
  if (!inventory) {
    db.prepare(
      'INSERT INTO product_inventory (product_id, current_qty, locked_qty, safety_stock) VALUES (?, 0, 0, ?)'
    ).run(productId, product.safety_stock || 0);
    inventory = db.prepare('SELECT * FROM product_inventory WHERE product_id = ?').get(productId);
  } else if ((inventory.safety_stock || 0) !== (product.safety_stock || 0)) {
    db.prepare(
      'UPDATE product_inventory SET safety_stock = ?, last_updated = datetime(\'now\',\'localtime\') WHERE product_id = ?'
    ).run(product.safety_stock || 0, productId);
    inventory = db.prepare('SELECT * FROM product_inventory WHERE product_id = ?').get(productId);
  }

  return inventory;
}

function getAvailableQty(inventory) {
  return normalizeNumber((inventory?.current_qty || 0) - (inventory?.locked_qty || 0));
}

function updateMaterialInventory(db, options) {
  const {
    materialId,
    materialName = '',
    currentDelta = 0,
    lockedDelta = 0,
    changeType = '调整',
    orderNo = '',
    orderType = '',
    remark = ''
  } = options;
  const inventory = ensureMaterialInventory(db, materialId);
  const beforeCurrentQty = normalizeNumber(inventory.current_qty || 0);
  const beforeLockedQty = normalizeNumber(inventory.locked_qty || 0);
  const afterCurrentQty = normalizeNumber(beforeCurrentQty + currentDelta);
  const afterLockedQty = normalizeNumber(beforeLockedQty + lockedDelta);

  if (afterLockedQty < -EPSILON) {
    throw new Error(`${materialName || '原材料'}锁定库存不能小于0`);
  }

  db.prepare(
    'UPDATE inventory SET current_qty = ?, locked_qty = ?, safety_stock = COALESCE((SELECT safety_stock FROM materials WHERE id = ?), safety_stock), last_updated = datetime(\'now\',\'localtime\') WHERE material_id = ?'
  ).run(afterCurrentQty, afterLockedQty, materialId, materialId);

  if (currentDelta !== 0 || lockedDelta !== 0) {
    db.prepare(
      'INSERT INTO inventory_records (material_id, material_name, change_type, quantity, before_qty, after_qty, related_order_no, related_order_type, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      materialId,
      materialName,
      changeType,
      currentDelta !== 0 ? currentDelta : lockedDelta,
      beforeCurrentQty,
      afterCurrentQty,
      orderNo,
      orderType,
      buildInventoryRemark(remark, currentDelta, lockedDelta)
    );
  }

  return {
    current_qty: afterCurrentQty,
    locked_qty: afterLockedQty,
    available_qty: normalizeNumber(afterCurrentQty - afterLockedQty)
  };
}

function updateProductInventory(db, options) {
  const {
    productId,
    productName = '',
    currentDelta = 0,
    lockedDelta = 0,
    changeType = '调整',
    orderNo = '',
    orderType = '',
    remark = ''
  } = options;
  const inventory = ensureProductInventory(db, productId);
  const beforeCurrentQty = normalizeNumber(inventory.current_qty || 0);
  const beforeLockedQty = normalizeNumber(inventory.locked_qty || 0);
  const afterCurrentQty = normalizeNumber(beforeCurrentQty + currentDelta);
  const afterLockedQty = normalizeNumber(beforeLockedQty + lockedDelta);

  if (afterLockedQty < -EPSILON) {
    throw new Error(`${productName || '产品'}锁定库存不能小于0`);
  }

  db.prepare(
    'UPDATE product_inventory SET current_qty = ?, locked_qty = ?, safety_stock = COALESCE((SELECT safety_stock FROM products WHERE id = ?), safety_stock), last_updated = datetime(\'now\',\'localtime\') WHERE product_id = ?'
  ).run(afterCurrentQty, afterLockedQty, productId, productId);

  if (currentDelta !== 0 || lockedDelta !== 0) {
    db.prepare(
      'INSERT INTO product_inventory_records (product_id, product_name, change_type, quantity, before_qty, after_qty, related_order_no, related_order_type, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      productId,
      productName,
      changeType,
      currentDelta !== 0 ? currentDelta : lockedDelta,
      beforeCurrentQty,
      afterCurrentQty,
      orderNo,
      orderType,
      buildInventoryRemark(remark, currentDelta, lockedDelta)
    );
  }

  return {
    current_qty: afterCurrentQty,
    locked_qty: afterLockedQty,
    available_qty: normalizeNumber(afterCurrentQty - afterLockedQty)
  };
}

module.exports = {
  ensureMaterialInventory,
  ensureProductInventory,
  getAvailableQty,
  normalizeNumber,
  updateMaterialInventory,
  updateProductInventory
};
