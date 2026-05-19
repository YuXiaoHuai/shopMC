const { getDb } = require('../database/connection');
const { generateOrderNo } = require('../utils/orderNo');
const { acquireLock, releaseLock } = require('../utils/lock');
const {
  PurchaseStatus,
  assertPositiveQuantity,
  changeMaterialInventory,
  ensureMaterialExists,
  toNumber
} = require('./_shared');

function normalizePurchaseItems(db, items = []) {
  if (!items.length) {
    throw new Error('采购单至少需要一条明细');
  }

  return items.map((item, index) => {
    assertPositiveQuantity(item.quantity, `第 ${index + 1} 行采购数量必须大于 0`);
    const material = ensureMaterialExists(db, item.material_id);
    const price = toNumber(item.price);
    const quantity = toNumber(item.quantity);
    return {
      material_id: item.material_id,
      material_name: material.name,
      spec: item.spec || material.spec || '',
      unit: item.unit || material.unit,
      quantity,
      price,
      amount: quantity * price
    };
  });
}

const handlers = {
  'purchase:list': (params = {}) => {
    const db = getDb();
    const { keyword = '', status = '', supplierId = '', page = 1, pageSize = 20 } = params;
    let where = 'WHERE 1=1';
    const binds = [];

    if (keyword) {
      where += ' AND (order_no LIKE ? OR supplier_name LIKE ?)';
      binds.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (status) {
      where += ' AND status = ?';
      binds.push(status);
    }
    if (supplierId) {
      where += ' AND supplier_id = ?';
      binds.push(supplierId);
    }

    const total = db.prepare(`SELECT COUNT(*) as cnt FROM purchase_orders ${where}`).get(...binds).cnt;
    const data = db
      .prepare(`SELECT * FROM purchase_orders ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...binds, pageSize, (page - 1) * pageSize);

    return { data, total };
  },

  'purchase:get': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    if (!order) return null;

    order.items = db.prepare('SELECT * FROM purchase_order_items WHERE order_id = ?').all(id);
    order.receiving = db
      .prepare('SELECT * FROM purchase_receiving WHERE order_id = ? ORDER BY receive_date DESC, id DESC')
      .all(id);

    return order;
  },

  'purchase:create': (data) => {
    const db = getDb();
    const supplier = db.prepare('SELECT id, name FROM suppliers WHERE id = ?').get(data.supplier_id);
    if (!supplier) {
      throw new Error('供应商不存在');
    }

    const items = normalizePurchaseItems(db, data.items);
    const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);
    const orderNo = generateOrderNo('PO');

    const result = db.transaction(() => {
      const orderResult = db
        .prepare(
          'INSERT INTO purchase_orders (order_no, supplier_id, supplier_name, order_date, expected_date, total_amount, remark) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .run(
          orderNo,
          supplier.id,
          supplier.name,
          data.order_date,
          data.expected_date || '',
          totalAmount,
          data.remark || ''
        );

      const orderId = Number(orderResult.lastInsertRowid);
      const insertItem = db.prepare(
        'INSERT INTO purchase_order_items (order_id, material_id, material_name, spec, unit, quantity, price, amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      );

      for (const item of items) {
        insertItem.run(
          orderId,
          item.material_id,
          item.material_name,
          item.spec,
          item.unit,
          item.quantity,
          item.price,
          item.amount
        );
      }

      return { id: orderId, orderNo };
    })();

    return result;
  },

  'purchase:update': (params) => {
    const { id, ...data } = params;
    const db = getDb();
    const lock = acquireLock('purchase_order', id);
    if (!lock.locked) {
      throw new Error(lock.message);
    }

    try {
      const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
      if (!order) {
        throw new Error('采购单不存在');
      }
      if ([PurchaseStatus.COMPLETED, PurchaseStatus.CANCELLED].includes(order.status)) {
        throw new Error('已完成或已取消的采购单不能修改');
      }
      const receivedCount = db
        .prepare(
          'SELECT COUNT(*) as cnt FROM purchase_order_items WHERE order_id = ? AND received_qty > 0'
        )
        .get(id).cnt;
      if (receivedCount > 0) {
        throw new Error('已有到货记录的采购单不能修改明细');
      }

      const supplier = db.prepare('SELECT id, name FROM suppliers WHERE id = ?').get(data.supplier_id);
      if (!supplier) {
        throw new Error('供应商不存在');
      }

      const items = normalizePurchaseItems(db, data.items);
      const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);

      db.transaction(() => {
        db.prepare(
          'UPDATE purchase_orders SET supplier_id=?, supplier_name=?, order_date=?, expected_date=?, total_amount=?, remark=? WHERE id=?'
        ).run(
          supplier.id,
          supplier.name,
          data.order_date,
          data.expected_date || '',
          totalAmount,
          data.remark || '',
          id
        );

        db.prepare('DELETE FROM purchase_order_items WHERE order_id = ?').run(id);
        const insertItem = db.prepare(
          'INSERT INTO purchase_order_items (order_id, material_id, material_name, spec, unit, quantity, price, amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );

        for (const item of items) {
          insertItem.run(
            id,
            item.material_id,
            item.material_name,
            item.spec,
            item.unit,
            item.quantity,
            item.price,
            item.amount
          );
        }
      })();

      return true;
    } finally {
      releaseLock('purchase_order', id);
    }
  },

  'purchase:receive': (data) => {
    const db = getDb();
    const { orderId, items = [] } = data;
    if (!items.length) {
      throw new Error('请选择到货明细');
    }

    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(orderId);
    if (!order) {
      throw new Error('采购单不存在');
    }
    if ([PurchaseStatus.COMPLETED, PurchaseStatus.CANCELLED].includes(order.status)) {
      throw new Error('当前采购单状态不允许到货');
    }

    db.transaction(() => {
      for (const item of items) {
        assertPositiveQuantity(item.quantity, '到货数量必须大于 0');
        const orderItem = db
          .prepare('SELECT * FROM purchase_order_items WHERE id = ? AND order_id = ?')
          .get(item.itemId, orderId);
        if (!orderItem) {
          throw new Error('采购单明细不存在');
        }

        const remainingQty = toNumber(orderItem.quantity) - toNumber(orderItem.received_qty);
        if (toNumber(item.quantity) > remainingQty) {
          throw new Error(`物料 ${orderItem.material_name} 到货数量超过剩余待到货数量`);
        }

        db.prepare(
          'INSERT INTO purchase_receiving (order_id, order_item_id, material_id, quantity, remark) VALUES (?, ?, ?, ?, ?)'
        ).run(orderId, item.itemId, orderItem.material_id, item.quantity, item.remark || '');

        db.prepare('UPDATE purchase_order_items SET received_qty = received_qty + ? WHERE id = ?').run(
          item.quantity,
          item.itemId
        );

        changeMaterialInventory(db, {
          materialId: orderItem.material_id,
          materialName: orderItem.material_name,
          quantity: toNumber(item.quantity),
          changeType: '采购入库',
          relatedOrderNo: order.order_no,
          relatedOrderType: '采购单',
          remark: item.remark || ''
        });
      }

      const allItems = db.prepare('SELECT quantity, received_qty FROM purchase_order_items WHERE order_id = ?').all(orderId);
      const allReceived = allItems.every((item) => toNumber(item.received_qty) >= toNumber(item.quantity));
      const anyReceived = allItems.some((item) => toNumber(item.received_qty) > 0);
      const nextStatus = allReceived
        ? PurchaseStatus.COMPLETED
        : anyReceived
          ? PurchaseStatus.PARTIAL
          : PurchaseStatus.PENDING;

      db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(nextStatus, orderId);
    })();

    return true;
  },

  'purchase:cancel': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const order = db.prepare('SELECT status FROM purchase_orders WHERE id = ?').get(id);
    if (!order) {
      throw new Error('采购单不存在');
    }
    if (order.status !== PurchaseStatus.PENDING) {
      throw new Error('只能取消待到货状态的采购单');
    }

    db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(PurchaseStatus.CANCELLED, id);
    return true;
  },

  'purchase:releaseLock': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    releaseLock('purchase_order', id);
    return true;
  }
};

module.exports = handlers;
