const { getDb } = require('../database/connection');

function generateCode(db) {
  const row = db.prepare("SELECT code FROM materials ORDER BY id DESC LIMIT 1").get();
  if (!row) return 'M000001';
  const num = parseInt(row.code.slice(1), 10) + 1;
  return 'M' + String(num).padStart(6, '0');
}

const handlers = {
  'materials:list': (params = {}) => {
    const db = getDb();
    const { keyword = '', status = '', page = 1, pageSize = 20 } = params;
    let where = 'WHERE 1=1';
    const binds = [];

    if (keyword) {
      where += ' AND (name LIKE ? OR code LIKE ? OR spec LIKE ?)';
      const like = `%${keyword}%`;
      binds.push(like, like, like);
    }
    if (status) {
      where += ' AND status = ?';
      binds.push(status);
    }

    const total = db.prepare(`SELECT COUNT(*) as cnt FROM materials ${where}`).get(...binds).cnt;
    const offset = (page - 1) * pageSize;
    const data = db
      .prepare(`SELECT * FROM materials ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...binds, pageSize, offset);

    return { data, total };
  },

  'materials:get': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    return getDb().prepare('SELECT * FROM materials WHERE id = ?').get(id);
  },

  'materials:listAll': () =>
    getDb()
      .prepare("SELECT id, code, name, spec, unit, price, supplier_id FROM materials WHERE status = '启用' ORDER BY code")
      .all(),

  'materials:create': (data) => {
    const db = getDb();
    const code = generateCode(db);
    const result = db
      .prepare(
        'INSERT INTO materials (code, name, spec, category, unit, price, safety_stock, supplier_id, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        code,
        data.name,
        data.spec || '',
        data.category || '',
        data.unit,
        data.price || 0,
        data.safety_stock || 0,
        data.supplier_id || null,
        data.remark || ''
      );

    db.prepare(
      'INSERT OR IGNORE INTO inventory (material_id, current_qty, locked_qty, safety_stock) VALUES (?, 0, 0, ?)'
    ).run(result.lastInsertRowid, data.safety_stock || 0);

    return { id: result.lastInsertRowid, code };
  },

  'materials:update': (params) => {
    const { id, ...data } = params;
    const db = getDb();

    db.prepare(
      'UPDATE materials SET name=?, spec=?, category=?, unit=?, price=?, safety_stock=?, supplier_id=?, status=?, remark=? WHERE id=?'
    ).run(
      data.name,
      data.spec || '',
      data.category || '',
      data.unit,
      data.price || 0,
      data.safety_stock || 0,
      data.supplier_id || null,
      data.status || '启用',
      data.remark || '',
      id
    );

    db.prepare('UPDATE inventory SET safety_stock = ? WHERE material_id = ?').run(
      data.safety_stock || 0,
      id
    );

    return true;
  },

  'materials:remove': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const refs = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM purchase_order_items WHERE material_id = ? " +
          "UNION ALL SELECT COUNT(*) FROM work_order_materials WHERE material_id = ? " +
          "UNION ALL SELECT COUNT(*) FROM bom_items WHERE material_id = ?"
      )
      .get(id, id, id);

    if (refs.cnt > 0) {
      throw new Error('该原材料已被单据引用，无法删除，请改为停用');
    }

    db.prepare('DELETE FROM materials WHERE id = ?').run(id);
    return true;
  },

  'materials:importData': (rows) => {
    const db = getDb();
    let success = 0;
    const errors = [];
    const insert = db.prepare(
      'INSERT INTO materials (code, name, spec, category, unit, price, safety_stock, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );

    db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        try {
          const row = rows[i];
          if (!row.name || !row.unit) {
            errors.push({ row: i + 1, reason: '名称和单位为必填项' });
            continue;
          }

          const code = row.code || generateCode(db);
          const result = insert.run(
            code,
            row.name,
            row.spec || '',
            row.category || '',
            row.unit,
            row.price || 0,
            row.safety_stock || 0,
            row.remark || ''
          );

          db.prepare(
            'INSERT OR IGNORE INTO inventory (material_id, current_qty, locked_qty, safety_stock) VALUES (?, 0, 0, ?)'
          ).run(result.lastInsertRowid, row.safety_stock || 0);

          success++;
        } catch (error) {
          errors.push({ row: i + 1, reason: error.message });
        }
      }
    })();

    return { success, errors };
  }
};

module.exports = handlers;
