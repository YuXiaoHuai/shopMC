const { getDb } = require('../database/connection');
const {
  changeMaterialInventory,
  ensureMaterialExists
} = require('./_shared');

const INVENTORY_SELECT = `
  SELECT
    m.id AS material_id,
    m.code AS material_code,
    m.name AS material_name,
    m.spec,
    m.category,
    m.unit,
    COALESCE(i.current_qty, 0) AS current_qty,
    COALESCE(i.safety_stock, m.safety_stock, 0) AS safety_stock,
    COALESCE(i.max_stock, 0) AS max_stock,
    i.last_updated
  FROM materials m
  LEFT JOIN inventory i ON i.material_id = m.id
`;

const handlers = {
  'inventory:list': (params = {}) => {
    const db = getDb();
    const { keyword = '', category = '', belowSafety = false, page = 1, pageSize = 20 } = params;
    let where = 'WHERE 1=1';
    const binds = [];

    if (keyword) {
      where += ' AND (m.name LIKE ? OR m.code LIKE ?)';
      binds.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (category) {
      where += ' AND m.category = ?';
      binds.push(category);
    }
    if (belowSafety) {
      where += ' AND COALESCE(i.safety_stock, m.safety_stock, 0) > 0 AND COALESCE(i.current_qty, 0) < COALESCE(i.safety_stock, m.safety_stock, 0)';
    }

    const total = db.prepare(`SELECT COUNT(*) as cnt ${INVENTORY_SELECT} ${where}`).get(...binds).cnt;
    const data = db
      .prepare(`${INVENTORY_SELECT} ${where} ORDER BY m.code LIMIT ? OFFSET ?`)
      .all(...binds, pageSize, (page - 1) * pageSize);

    return { data, total };
  },

  'inventory:get': (params) => {
    const materialId = typeof params === 'object' ? params.materialId || params.id : params;
    const db = getDb();
    return db.prepare(`${INVENTORY_SELECT} WHERE m.id = ?`).get(materialId);
  },

  'inventory:adjust': (data) => {
    const db = getDb();
    const { materialId, quantity, reason } = data;
    const material = ensureMaterialExists(db, materialId);

    db.transaction(() => {
      changeMaterialInventory(db, {
        materialId,
        materialName: material.name,
        quantity,
        changeType: '手动调整',
        relatedOrderType: '手动调整',
        remark: reason || ''
      });
    })();

    return true;
  },

  'inventory:records': (params = {}) => {
    const db = getDb();
    const { materialId = '', changeType = '', startDate = '', endDate = '', page = 1, pageSize = 20 } = params;
    let where = 'WHERE 1=1';
    const binds = [];
    if (materialId) {
      where += ' AND ir.material_id = ?';
      binds.push(materialId);
    }
    if (changeType) {
      where += ' AND ir.change_type = ?';
      binds.push(changeType);
    }
    if (startDate) {
      where += ' AND ir.operate_time >= ?';
      binds.push(startDate);
    }
    if (endDate) {
      where += ' AND ir.operate_time <= ?';
      binds.push(`${endDate} 23:59:59`);
    }

    const total = db.prepare(`SELECT COUNT(*) as cnt FROM inventory_records ir ${where}`).get(...binds).cnt;
    const data = db
      .prepare(`SELECT ir.* FROM inventory_records ir ${where} ORDER BY ir.operate_time DESC, ir.id DESC LIMIT ? OFFSET ?`)
      .all(...binds, pageSize, (page - 1) * pageSize);

    return { data, total };
  },

  'inventory:alerts': () =>
    getDb()
      .prepare(
        `${INVENTORY_SELECT}
         WHERE COALESCE(i.safety_stock, m.safety_stock, 0) > 0
           AND COALESCE(i.current_qty, 0) < COALESCE(i.safety_stock, m.safety_stock, 0)
         ORDER BY
           CASE
             WHEN COALESCE(i.safety_stock, m.safety_stock, 0) = 0 THEN 1
             ELSE COALESCE(i.current_qty, 0) * 1.0 / COALESCE(i.safety_stock, m.safety_stock, 0)
           END ASC,
           m.code ASC`
      )
      .all(),

  'inventory:dashboardSummary': () => {
    const db = getDb();
    const totalMaterials = db.prepare('SELECT COUNT(*) as cnt FROM materials').get().cnt;
    const lowStockCount = db
      .prepare(
        `SELECT COUNT(*) as cnt
         FROM materials m
         LEFT JOIN inventory i ON i.material_id = m.id
         WHERE COALESCE(i.safety_stock, m.safety_stock, 0) > 0
           AND COALESCE(i.current_qty, 0) < COALESCE(i.safety_stock, m.safety_stock, 0)`
      )
      .get().cnt;
    const negativeStockCount = db
      .prepare(
        `SELECT COUNT(*) as cnt
         FROM materials m
         LEFT JOIN inventory i ON i.material_id = m.id
         WHERE COALESCE(i.current_qty, 0) < 0`
      )
      .get().cnt;

    return { totalMaterials, lowStockCount, negativeStockCount };
  }
};

module.exports = handlers;
