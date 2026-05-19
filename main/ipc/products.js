const { getDb } = require('../database/connection');

function generateCode(db) {
  const row = db.prepare('SELECT code FROM products ORDER BY id DESC LIMIT 1').get();
  if (!row) return 'P000001';
  const num = parseInt(row.code.slice(1), 10) + 1;
  return 'P' + String(num).padStart(6, '0');
}

const handlers = {
  'products:list': (params = {}) => {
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

    const total = db.prepare(`SELECT COUNT(*) as cnt FROM products ${where}`).get(...binds).cnt;
    const offset = (page - 1) * pageSize;
    const data = db
      .prepare(`SELECT * FROM products ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...binds, pageSize, offset);

    return { data, total };
  },

  'products:get': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    return getDb().prepare('SELECT * FROM products WHERE id = ?').get(id);
  },

  'products:listAll': () =>
    getDb()
      .prepare("SELECT id, code, name, spec, unit, price FROM products WHERE status = '启用' ORDER BY code")
      .all(),

  'products:create': (data) => {
    const db = getDb();
    const code = data.code || generateCode(db);
    const result = db
      .prepare(
        'INSERT INTO products (code, name, spec, category, unit, price, safety_stock, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        code,
        data.name,
        data.spec || '',
        data.category || '',
        data.unit,
        data.price || 0,
        data.safety_stock || 0,
        data.remark || ''
      );

    db.prepare(
      'INSERT OR IGNORE INTO product_inventory (product_id, current_qty, safety_stock, locked_qty) VALUES (?, 0, ?, 0)'
    ).run(result.lastInsertRowid, data.safety_stock || 0);

    return { id: result.lastInsertRowid, code };
  },

  'products:update': (params) => {
    const { id, ...data } = params;
    const db = getDb();

    db.prepare(
      'UPDATE products SET name=?, spec=?, category=?, unit=?, price=?, safety_stock=?, status=?, remark=? WHERE id=?'
    ).run(
      data.name,
      data.spec || '',
      data.category || '',
      data.unit,
      data.price || 0,
      data.safety_stock || 0,
      data.status || '启用',
      data.remark || '',
      id
    );

    db.prepare('UPDATE product_inventory SET safety_stock = ? WHERE product_id = ?').run(
      data.safety_stock || 0,
      id
    );

    return true;
  },

  'products:remove': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const refs = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM sales_order_items WHERE product_id = ? " +
          "UNION ALL SELECT COUNT(*) FROM work_orders WHERE product_id = ? " +
          "UNION ALL SELECT COUNT(*) FROM bom WHERE product_id = ?"
      )
      .get(id, id, id);

    if (refs.cnt > 0) {
      throw new Error('该产品已被引用，无法删除');
    }

    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return true;
  },

  'products:importData': (rows) => {
    const db = getDb();
    let success = 0;
    const errors = [];
    const insert = db.prepare(
      'INSERT INTO products (code, name, spec, category, unit, price, safety_stock, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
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
            'INSERT OR IGNORE INTO product_inventory (product_id, current_qty, safety_stock, locked_qty) VALUES (?, 0, ?, 0)'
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
