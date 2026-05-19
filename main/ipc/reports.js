const { getDb } = require('../database/connection');

const MATERIAL_INVENTORY_BASE = `
  FROM materials m
  LEFT JOIN inventory i ON i.material_id = m.id
`;

const PRODUCT_INVENTORY_BASE = `
  FROM products p
  LEFT JOIN product_inventory pi ON pi.product_id = p.id
`;

function buildMaterialInventoryReport(params = {}) {
  const db = getDb();
  const { category = '' } = params;
  let where = 'WHERE 1=1';
  const binds = [];

  if (category) {
    where += ' AND m.category = ?';
    binds.push(category);
  }

  const summary = db
    .prepare(
      `SELECT
         m.category,
         COUNT(*) as count,
         SUM(COALESCE(i.current_qty, 0) * m.price) as total_value
       ${MATERIAL_INVENTORY_BASE}
       ${where}
       GROUP BY m.category`
    )
    .all(...binds);

  const details = db
    .prepare(
      `SELECT
         m.code,
         m.name,
         m.spec,
         m.unit,
         m.price,
         COALESCE(i.current_qty, 0) as current_qty,
         COALESCE(i.safety_stock, m.safety_stock, 0) as safety_stock,
         (COALESCE(i.current_qty, 0) * m.price) as value
       ${MATERIAL_INVENTORY_BASE}
       ${where}
       ORDER BY m.category, m.code`
    )
    .all(...binds);

  const alerts = db
    .prepare(
      `SELECT
         m.code,
         m.name,
         m.unit,
         COALESCE(i.current_qty, 0) as current_qty,
         COALESCE(i.safety_stock, m.safety_stock, 0) as safety_stock
       ${MATERIAL_INVENTORY_BASE}
       WHERE COALESCE(i.safety_stock, m.safety_stock, 0) > 0
         AND COALESCE(i.current_qty, 0) < COALESCE(i.safety_stock, m.safety_stock, 0)
       ORDER BY m.code`
    )
    .all();

  return { summary, details, alerts };
}

function buildProductInventoryReport() {
  const db = getDb();

  const summary = db
    .prepare(
      `SELECT
         COUNT(*) as product_count,
         SUM(COALESCE(pi.current_qty, 0)) as total_qty,
         SUM(COALESCE(pi.locked_qty, 0)) as locked_qty,
         SUM(COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) as available_qty,
         SUM((COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) * p.price) as available_value
       ${PRODUCT_INVENTORY_BASE}`
    )
    .get();

  const details = db
    .prepare(
      `SELECT
         p.code,
         p.name,
         p.spec,
         p.unit,
         p.price,
         COALESCE(pi.current_qty, 0) as current_qty,
         COALESCE(pi.locked_qty, 0) as locked_qty,
         COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0) as available_qty,
         COALESCE(pi.safety_stock, p.safety_stock, 0) as safety_stock,
         (COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) * p.price as available_value
       ${PRODUCT_INVENTORY_BASE}
       ORDER BY p.code`
    )
    .all();

  const alerts = db
    .prepare(
      `SELECT
         p.code,
         p.name,
         p.unit,
         COALESCE(pi.current_qty, 0) as current_qty,
         COALESCE(pi.locked_qty, 0) as locked_qty,
         COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0) as available_qty,
         COALESCE(pi.safety_stock, p.safety_stock, 0) as safety_stock
       ${PRODUCT_INVENTORY_BASE}
       WHERE COALESCE(pi.safety_stock, p.safety_stock, 0) > 0
         AND (COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) < COALESCE(pi.safety_stock, p.safety_stock, 0)
       ORDER BY p.code`
    )
    .all();

  return { summary, details, alerts };
}

const handlers = {
  'reports:inventory': (params = {}) => buildMaterialInventoryReport(params),
  'reports:materialInventory': (params = {}) => buildMaterialInventoryReport(params),
  'reports:productInventory': () => buildProductInventoryReport(),

  'reports:purchase': (params = {}) => {
    const db = getDb();
    const { supplierId = '', startDate = '', endDate = '' } = params;
    let where = 'WHERE 1=1';
    const binds = [];
    if (supplierId) {
      where += ' AND po.supplier_id = ?';
      binds.push(supplierId);
    }
    if (startDate) {
      where += ' AND po.order_date >= ?';
      binds.push(startDate);
    }
    if (endDate) {
      where += ' AND po.order_date <= ?';
      binds.push(endDate);
    }

    const bySupplier = db
      .prepare(
        `SELECT po.supplier_name, COUNT(DISTINCT po.id) as order_count, SUM(po.total_amount) as total_amount
         FROM purchase_orders po ${where}
         GROUP BY po.supplier_id`
      )
      .all(...binds);

    const details = db
      .prepare(
        `SELECT po.order_no, po.supplier_name, po.order_date, po.status, po.total_amount
         FROM purchase_orders po ${where}
         ORDER BY po.order_date DESC, po.id DESC`
      )
      .all(...binds);

    return { bySupplier, details };
  },

  'reports:sales': (params = {}) => {
    const db = getDb();
    const { customerId = '', startDate = '', endDate = '' } = params;
    let where = 'WHERE 1=1';
    const binds = [];
    if (customerId) {
      where += ' AND so.customer_id = ?';
      binds.push(customerId);
    }
    if (startDate) {
      where += ' AND so.order_date >= ?';
      binds.push(startDate);
    }
    if (endDate) {
      where += ' AND so.order_date <= ?';
      binds.push(endDate);
    }

    const byCustomer = db
      .prepare(
        `SELECT so.customer_name, COUNT(DISTINCT so.id) as order_count, SUM(so.total_amount) as total_amount
         FROM sales_orders so ${where}
         GROUP BY so.customer_id`
      )
      .all(...binds);

    const details = db
      .prepare(
        `SELECT so.order_no, so.customer_name, so.order_date, so.status, so.total_amount
         FROM sales_orders so ${where}
         ORDER BY so.order_date DESC, so.id DESC`
      )
      .all(...binds);

    return { byCustomer, details };
  },

  'reports:production': (params = {}) => {
    const db = getDb();
    const { productId = '', startDate = '', endDate = '' } = params;
    let where = 'WHERE 1=1';
    const binds = [];
    if (productId) {
      where += ' AND wo.product_id = ?';
      binds.push(productId);
    }
    if (startDate) {
      where += ' AND wo.created_at >= ?';
      binds.push(startDate);
    }
    if (endDate) {
      where += ' AND wo.created_at <= ?';
      binds.push(`${endDate} 23:59:59`);
    }

    const byProduct = db
      .prepare(
        `SELECT wo.product_name, COUNT(DISTINCT wo.id) as order_count, SUM(wo.quantity) as total_qty
         FROM work_orders wo ${where}
         GROUP BY wo.product_id`
      )
      .all(...binds);

    const details = db
      .prepare(
        `SELECT wo.order_no, wo.product_name, wo.quantity, wo.status, wo.created_at, wo.completed_at
         FROM work_orders wo ${where}
         ORDER BY wo.created_at DESC, wo.id DESC`
      )
      .all(...binds);

    return { byProduct, details };
  }
};

module.exports = handlers;
