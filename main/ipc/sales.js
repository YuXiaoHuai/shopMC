const { getDb } = require('../database/connection');
const { generateOrderNo } = require('../utils/orderNo');
const {
  ProductionStatus,
  SalesStatus,
  assertPositiveQuantity,
  cancelWorkOrder,
  changeProductInventory,
  consumeProductInventory,
  createWorkOrder,
  ensureProductExists,
  releaseProductReservation,
  reserveProductInventory,
  toNumber
} = require('./_shared');

function normalizeSalesItems(db, items = []) {
  if (!items.length) {
    throw new Error('销售单至少需要一条明细');
  }

  return items.map((item, index) => {
    assertPositiveQuantity(item.quantity, `第 ${index + 1} 行销售数量必须大于 0`);
    const product = ensureProductExists(db, item.product_id);
    const quantity = toNumber(item.quantity);
    const price = toNumber(item.price);
    return {
      product_id: item.product_id,
      product_name: product.name,
      spec: item.spec || product.spec || '',
      unit: item.unit || product.unit,
      quantity,
      price,
      amount: quantity * price
    };
  });
}

function loadSalesOrder(db, orderId) {
  const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(orderId);
  if (!order) {
    throw new Error('销售单不存在');
  }
  return order;
}

function upsertSalesOrderItems(db, orderId, items) {
  const insertItem = db.prepare(
    'INSERT INTO sales_order_items (order_id, product_id, product_name, spec, unit, quantity, price, amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  return items.map((item) => {
    const result = insertItem.run(
      orderId,
      item.product_id,
      item.product_name,
      item.spec,
      item.unit,
      item.quantity,
      item.price,
      item.amount
    );
    return { ...item, orderItemId: Number(result.lastInsertRowid) };
  });
}

function planSalesInventory(db, orderId, orderNo, itemRows) {
  const shortages = new Map();
  const workOrderIds = [];

  for (const item of itemRows) {
    const { reservedQty, shortageQty } = reserveProductInventory(db, item.product_id, item.quantity);
    if (reservedQty > 0) {
      db.prepare(
        'INSERT INTO sales_order_reservations (order_id, order_item_id, product_id, quantity) VALUES (?, ?, ?, ?)'
      ).run(orderId, item.orderItemId, item.product_id, reservedQty);
    }
    if (shortageQty > 0) {
      const currentQty = shortages.get(item.product_id) || {
        productId: item.product_id,
        productName: item.product_name,
        quantity: 0
      };
      currentQty.quantity += shortageQty;
      shortages.set(item.product_id, currentQty);
    }
  }

  for (const shortage of shortages.values()) {
    const workOrder = createWorkOrder(db, {
      productId: shortage.productId,
      quantity: shortage.quantity,
      relatedSalesOrderId: orderId,
      remark: `销售单 ${orderNo} 库存不足自动生成`,
      requireBom: true
    });
    workOrderIds.push(workOrder.id);
  }

  return {
    needProduction: shortages.size > 0,
    autoWorkOrderId: workOrderIds[0] || null
  };
}

function releaseSalesReservations(db, orderId) {
  const reservations = db
    .prepare('SELECT * FROM sales_order_reservations WHERE order_id = ?')
    .all(orderId);

  for (const reservation of reservations) {
    releaseProductReservation(db, reservation.product_id, reservation.quantity);
  }

  db.prepare('DELETE FROM sales_order_reservations WHERE order_id = ?').run(orderId);
}

function cancelLinkedWorkOrders(db, salesOrderId, options = {}) {
  const { rejectCompleted = false, reason = '销售单取消回滚' } = options;
  const linkedWorkOrders = db
    .prepare('SELECT id, status FROM work_orders WHERE related_sales_order_id = ? ORDER BY id')
    .all(salesOrderId);

  if (rejectCompleted) {
    const completed = linkedWorkOrders.find((order) => order.status === ProductionStatus.COMPLETED);
    if (completed) {
      throw new Error('已完工的关联工单存在，当前销售单不能修改');
    }
  }

  for (const workOrder of linkedWorkOrders) {
    if ([ProductionStatus.CANCELLED, ProductionStatus.COMPLETED].includes(workOrder.status)) {
      continue;
    }
    cancelWorkOrder(db, workOrder.id, reason);
  }
}

const handlers = {
  'sales:list': (params = {}) => {
    const db = getDb();
    const { keyword = '', status = '', customerId = '', page = 1, pageSize = 20 } = params;
    let where = 'WHERE 1=1';
    const binds = [];
    if (keyword) {
      where += ' AND (order_no LIKE ? OR customer_name LIKE ?)';
      binds.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (status) {
      where += ' AND status = ?';
      binds.push(status);
    }
    if (customerId) {
      where += ' AND customer_id = ?';
      binds.push(customerId);
    }
    const total = db.prepare(`SELECT COUNT(*) as cnt FROM sales_orders ${where}`).get(...binds).cnt;
    const data = db
      .prepare(`SELECT * FROM sales_orders ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...binds, pageSize, (page - 1) * pageSize);
    return { data, total };
  },

  'sales:get': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(id);
    if (!order) return null;
    order.items = db.prepare('SELECT * FROM sales_order_items WHERE order_id = ?').all(id);
    order.shipping = db
      .prepare('SELECT * FROM shipping_records WHERE order_id = ? ORDER BY ship_date DESC, id DESC')
      .all(id);
    order.reservations = db
      .prepare('SELECT * FROM sales_order_reservations WHERE order_id = ? ORDER BY order_item_id')
      .all(id);
    return order;
  },

  'sales:create': (data) => {
    const db = getDb();
    const customer = db.prepare('SELECT id, name FROM customers WHERE id = ?').get(data.customer_id);
    if (!customer) {
      throw new Error('客户不存在');
    }

    const items = normalizeSalesItems(db, data.items);
    const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);
    const orderNo = generateOrderNo('SO');

    const result = db.transaction(() => {
      const orderResult = db
        .prepare(
          'INSERT INTO sales_orders (order_no, customer_id, customer_name, order_date, delivery_date, status, total_amount, destination, contact_person, contact_phone, address, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(
          orderNo,
          customer.id,
          customer.name,
          data.order_date,
          data.delivery_date || '',
          SalesStatus.PENDING_PICK,
          totalAmount,
          data.destination || '',
          data.contact_person || '',
          data.contact_phone || '',
          data.address || '',
          data.remark || ''
        );

      const orderId = Number(orderResult.lastInsertRowid);
      const itemRows = upsertSalesOrderItems(db, orderId, items);
      const plan = planSalesInventory(db, orderId, orderNo, itemRows);
      const nextStatus = plan.needProduction ? SalesStatus.WAITING_PRODUCTION : SalesStatus.PENDING_PICK;

      db.prepare('UPDATE sales_orders SET status = ?, auto_work_order_id = ? WHERE id = ?').run(
        nextStatus,
        plan.autoWorkOrderId,
        orderId
      );

      return { id: orderId, orderNo };
    })();

    return result;
  },

  'sales:update': (params) => {
    const { id, ...data } = params;
    const db = getDb();
    const order = loadSalesOrder(db, id);
    if ([SalesStatus.SHIPPED, SalesStatus.COMPLETED, SalesStatus.CANCELLED].includes(order.status)) {
      throw new Error('已发货、已完成或已取消的销售单不能修改');
    }

    const shippedCount = db
      .prepare('SELECT COUNT(*) as cnt FROM sales_order_items WHERE order_id = ? AND shipped_qty > 0')
      .get(id).cnt;
    if (shippedCount > 0) {
      throw new Error('已有发货记录的销售单不能修改');
    }

    const customer = db.prepare('SELECT id, name FROM customers WHERE id = ?').get(data.customer_id);
    if (!customer) {
      throw new Error('客户不存在');
    }

    const items = normalizeSalesItems(db, data.items);
    const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);

    db.transaction(() => {
      cancelLinkedWorkOrders(db, id, { rejectCompleted: true, reason: '销售单修改回滚' });
      releaseSalesReservations(db, id);

      db.prepare(
        'UPDATE sales_orders SET customer_id=?, customer_name=?, order_date=?, delivery_date=?, status=?, total_amount=?, destination=?, contact_person=?, contact_phone=?, address=?, remark=?, auto_work_order_id = NULL WHERE id=?'
      ).run(
        customer.id,
        customer.name,
        data.order_date,
        data.delivery_date || '',
        SalesStatus.PENDING_PICK,
        totalAmount,
        data.destination || '',
        data.contact_person || '',
        data.contact_phone || '',
        data.address || '',
        data.remark || '',
        id
      );

      db.prepare('DELETE FROM sales_order_items WHERE order_id = ?').run(id);
      const itemRows = upsertSalesOrderItems(db, id, items);
      const plan = planSalesInventory(db, id, order.order_no, itemRows);
      const nextStatus = plan.needProduction ? SalesStatus.WAITING_PRODUCTION : SalesStatus.PENDING_PICK;

      db.prepare('UPDATE sales_orders SET status = ?, auto_work_order_id = ? WHERE id = ?').run(
        nextStatus,
        plan.autoWorkOrderId,
        id
      );
    })();

    return true;
  },

  'sales:ship': (data) => {
    const db = getDb();
    const { orderId, items = [] } = data;
    if (!items.length) {
      throw new Error('请选择发货明细');
    }

    const order = loadSalesOrder(db, orderId);
    if ([SalesStatus.CANCELLED, SalesStatus.COMPLETED].includes(order.status)) {
      throw new Error('当前销售单状态不允许发货');
    }

    db.transaction(() => {
      for (const item of items) {
        assertPositiveQuantity(item.quantity, '发货数量必须大于 0');
        const orderItem = db
          .prepare('SELECT * FROM sales_order_items WHERE id = ? AND order_id = ?')
          .get(item.itemId, orderId);
        if (!orderItem) {
          throw new Error('销售单明细不存在');
        }

        const remainingQty = toNumber(orderItem.quantity) - toNumber(orderItem.shipped_qty);
        if (toNumber(item.quantity) > remainingQty) {
          throw new Error(`产品 ${orderItem.product_name} 发货数量超过剩余待发货数量`);
        }

        const reservation = db
          .prepare('SELECT * FROM sales_order_reservations WHERE order_item_id = ?')
          .get(item.itemId);
        const reservedToConsume = Math.min(
          toNumber(item.quantity),
          reservation ? toNumber(reservation.quantity) : 0
        );

        db.prepare(
          'INSERT INTO shipping_records (order_id, order_item_id, product_id, quantity, remark) VALUES (?, ?, ?, ?, ?)'
        ).run(orderId, item.itemId, orderItem.product_id, item.quantity, item.remark || '');

        db.prepare('UPDATE sales_order_items SET shipped_qty = shipped_qty + ? WHERE id = ?').run(
          item.quantity,
          item.itemId
        );

        if (reservation) {
          const remainingReserved = toNumber(reservation.quantity) - reservedToConsume;
          if (remainingReserved > 0) {
            db.prepare('UPDATE sales_order_reservations SET quantity = ? WHERE id = ?').run(
              remainingReserved,
              reservation.id
            );
          } else {
            db.prepare('DELETE FROM sales_order_reservations WHERE id = ?').run(reservation.id);
          }
        }

        consumeProductInventory(db, {
          productId: orderItem.product_id,
          productName: orderItem.product_name,
          quantity: item.quantity,
          reservedQtyToRelease: reservedToConsume,
          changeType: '销售出库',
          relatedOrderNo: order.order_no,
          relatedOrderType: '销售单',
          remark: item.remark || ''
        });
      }

      const allItems = db.prepare('SELECT quantity, shipped_qty FROM sales_order_items WHERE order_id = ?').all(orderId);
      const allShipped = allItems.every((item) => toNumber(item.shipped_qty) >= toNumber(item.quantity));
      const anyShipped = allItems.some((item) => toNumber(item.shipped_qty) > 0);
      const nextStatus = allShipped
        ? SalesStatus.SHIPPED
        : anyShipped
          ? SalesStatus.PREPARING
          : order.status;

      db.prepare('UPDATE sales_orders SET status = ? WHERE id = ?').run(nextStatus, orderId);
    })();

    return true;
  },

  'sales:complete': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const order = loadSalesOrder(db, id);
    if (order.status !== SalesStatus.SHIPPED) {
      throw new Error('只有已发货的销售单才能完成');
    }

    db.prepare('UPDATE sales_orders SET status = ? WHERE id = ?').run(SalesStatus.COMPLETED, id);
    return true;
  },

  'sales:cancel': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const order = loadSalesOrder(db, id);
    if ([SalesStatus.SHIPPED, SalesStatus.COMPLETED].includes(order.status)) {
      throw new Error('已发货或已完成的销售单不能取消');
    }

    db.transaction(() => {
      const shippedItems = db
        .prepare('SELECT * FROM sales_order_items WHERE order_id = ? AND shipped_qty > 0')
        .all(id);
      for (const item of shippedItems) {
        changeProductInventory(db, {
          productId: item.product_id,
          productName: item.product_name,
          quantity: toNumber(item.shipped_qty),
          changeType: '销售取消回库',
          relatedOrderNo: order.order_no,
          relatedOrderType: '销售单'
        });
      }

      cancelLinkedWorkOrders(db, id, { reason: '销售单取消回滚' });
      releaseSalesReservations(db, id);

      db.prepare('UPDATE sales_orders SET status = ?, auto_work_order_id = NULL WHERE id = ?').run(
        SalesStatus.CANCELLED,
        id
      );
    })();

    return true;
  }
};

module.exports = handlers;
