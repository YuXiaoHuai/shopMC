const { getDb } = require('../database/connection');
const {
  changeProductInventory,
  ensureProductExists
} = require('./_shared');

const PRODUCT_INVENTORY_SELECT = `
  SELECT
    p.id AS product_id,
    p.code AS product_code,
    p.name AS product_name,
    p.spec,
    p.unit,
    COALESCE(pi.current_qty, 0) AS current_qty,
    COALESCE(pi.locked_qty, 0) AS locked_qty,
    COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0) AS available_qty,
    COALESCE(pi.safety_stock, p.safety_stock, 0) AS safety_stock,
    pi.last_updated
  FROM products p
  LEFT JOIN product_inventory pi ON pi.product_id = p.id
`;

const handlers = {
  'productInventory:list': (params = {}) => {
    const db = getDb();
    const { keyword = '', belowSafety = false, page = 1, pageSize = 20 } = params;
    let where = 'WHERE 1=1';
    const binds = [];
    if (keyword) {
      where += ' AND (p.name LIKE ? OR p.code LIKE ?)';
      binds.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (belowSafety) {
      where += ' AND COALESCE(pi.safety_stock, p.safety_stock, 0) > 0 AND (COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) < COALESCE(pi.safety_stock, p.safety_stock, 0)';
    }

    const total = db.prepare(`SELECT COUNT(*) as cnt ${PRODUCT_INVENTORY_SELECT} ${where}`).get(...binds).cnt;
    const data = db
      .prepare(`${PRODUCT_INVENTORY_SELECT} ${where} ORDER BY p.code LIMIT ? OFFSET ?`)
      .all(...binds, pageSize, (page - 1) * pageSize);

    return { data, total };
  },

  'productInventory:get': (params) => {
    const productId = typeof params === 'object' ? params.productId || params.id : params;
    const db = getDb();
    return db.prepare(`${PRODUCT_INVENTORY_SELECT} WHERE p.id = ?`).get(productId);
  },

  'productInventory:adjust': (data) => {
    const db = getDb();
    const { productId, quantity, reason } = data;
    const product = ensureProductExists(db, productId);

    db.transaction(() => {
      changeProductInventory(db, {
        productId,
        productName: product.name,
        quantity,
        changeType: '手动调整',
        relatedOrderType: '手动调整',
        remark: reason || ''
      });
    })();

    return true;
  },

  'productInventory:records': (params = {}) => {
    const db = getDb();
    const { productId = '', changeType = '', startDate = '', endDate = '', page = 1, pageSize = 20 } = params;
    let where = 'WHERE 1=1';
    const binds = [];
    if (productId) {
      where += ' AND pir.product_id = ?';
      binds.push(productId);
    }
    if (changeType) {
      where += ' AND pir.change_type = ?';
      binds.push(changeType);
    }
    if (startDate) {
      where += ' AND pir.operate_time >= ?';
      binds.push(startDate);
    }
    if (endDate) {
      where += ' AND pir.operate_time <= ?';
      binds.push(`${endDate} 23:59:59`);
    }

    const total = db.prepare(`SELECT COUNT(*) as cnt FROM product_inventory_records pir ${where}`).get(...binds).cnt;
    const data = db
      .prepare(`SELECT pir.* FROM product_inventory_records pir ${where} ORDER BY pir.operate_time DESC, pir.id DESC LIMIT ? OFFSET ?`)
      .all(...binds, pageSize, (page - 1) * pageSize);

    return { data, total };
  },

  'productInventory:alerts': () =>
    getDb()
      .prepare(
        `${PRODUCT_INVENTORY_SELECT}
         WHERE COALESCE(pi.safety_stock, p.safety_stock, 0) > 0
           AND (COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) < COALESCE(pi.safety_stock, p.safety_stock, 0)
         ORDER BY
           CASE
             WHEN COALESCE(pi.safety_stock, p.safety_stock, 0) = 0 THEN 1
             ELSE (COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) * 1.0 / COALESCE(pi.safety_stock, p.safety_stock, 0)
           END ASC,
           p.code ASC`
      )
      .all(),

  'productInventory:dashboardSummary': () => {
    const db = getDb();
    const totalProducts = db.prepare('SELECT COUNT(*) as cnt FROM products').get().cnt;
    const lowStockCount = db
      .prepare(
        `SELECT COUNT(*) as cnt
         FROM products p
         LEFT JOIN product_inventory pi ON pi.product_id = p.id
         WHERE COALESCE(pi.safety_stock, p.safety_stock, 0) > 0
           AND (COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) < COALESCE(pi.safety_stock, p.safety_stock, 0)`
      )
      .get().cnt;
    const negativeStockCount = db
      .prepare(
        `SELECT COUNT(*) as cnt
         FROM products p
         LEFT JOIN product_inventory pi ON pi.product_id = p.id
         WHERE (COALESCE(pi.current_qty, 0) - COALESCE(pi.locked_qty, 0)) < 0`
      )
      .get().cnt;

    return { totalProducts, lowStockCount, negativeStockCount };
  }
};

module.exports = handlers;
