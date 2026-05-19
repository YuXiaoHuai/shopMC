const { getDb } = require('../database/connection')

const handlers = {
  'bom:list': (params = {}) => {
    const db = getDb()
    const { productId = '', status = '', page = 1, pageSize = 20 } = params
    let where = 'WHERE 1=1'
    const binds = []
    if (productId) { where += ' AND b.product_id = ?'; binds.push(productId) }
    if (status) { where += ' AND b.status = ?'; binds.push(status) }
    const total = db.prepare(`SELECT COUNT(*) as cnt FROM bom b ${where}`).get(...binds).cnt
    const data = db.prepare(`
      SELECT b.*, p.name as product_name, p.code as product_code
      FROM bom b LEFT JOIN products p ON b.product_id = p.id
      ${where} ORDER BY b.id DESC LIMIT ? OFFSET ?
    `).all(...binds, pageSize, (page - 1) * pageSize)
    return { data, total }
  },

  'bom:get': (params) => {
    const id = typeof params === 'object' ? params.id : params
    const db = getDb()
    const bom = db.prepare(`
      SELECT b.*, p.name as product_name FROM bom b
      LEFT JOIN products p ON b.product_id = p.id WHERE b.id = ?
    `).get(id)
    if (!bom) return null
    bom.materials = db.prepare(`
      SELECT bi.*, m.name as material_name, m.spec, m.unit
      FROM bom_items bi LEFT JOIN materials m ON bi.material_id = m.id
      WHERE bi.bom_id = ?
    `).all(id)
    return bom
  },

  'bom:create': (data) => {
    const db = getDb()
    // 获取当前最大版本号
    const maxVer = db.prepare('SELECT MAX(version) as maxVer FROM bom WHERE product_id = ?').get(data.product_id)
    const version = (maxVer.maxVer || 0) + 1

    const result = db.prepare('INSERT INTO bom (product_id, version, remark) VALUES (?, ?, ?)').run(data.product_id, version, data.remark || '')
    const bomId = result.lastInsertRowid

    const insertItem = db.prepare('INSERT INTO bom_items (bom_id, material_id, quantity, remark) VALUES (?, ?, ?, ?)')
    db.transaction(() => {
      for (const item of (data.materials || [])) {
        insertItem.run(bomId, item.material_id, item.quantity, item.remark || '')
      }
    })()

    return { id: bomId, version }
  },

  'bom:update': (params) => {
    const { id, ...data } = params
    const db = getDb()
    db.prepare('UPDATE bom SET remark=?, updated_at=datetime(\'now\',\'localtime\') WHERE id=?').run(data.remark || '', id)
    // 删除旧明细，插入新明细
    db.prepare('DELETE FROM bom_items WHERE bom_id = ?').run(id)
    const insertItem = db.prepare('INSERT INTO bom_items (bom_id, material_id, quantity, remark) VALUES (?, ?, ?, ?)')
    db.transaction(() => {
      for (const item of (data.materials || [])) {
        insertItem.run(id, item.material_id, item.quantity, item.remark || '')
      }
    })()
    return true
  },

  'bom:remove': (params) => {
    const id = typeof params === 'object' ? params.id : params
    const db = getDb()
    const ref = db.prepare('SELECT COUNT(*) as cnt FROM work_orders WHERE bom_id = ?').get(id)
    if (ref.cnt > 0) throw new Error('该BOM已被生产工单引用，无法删除')
    db.prepare('DELETE FROM bom WHERE id = ?').run(id)
    return true
  },

  'bom:toggleStatus': (params) => {
    const id = typeof params === 'object' ? params.id : params
    const db = getDb()
    const bom = db.prepare('SELECT status FROM bom WHERE id = ?').get(id)
    if (!bom) throw new Error('BOM不存在')
    const newStatus = bom.status === '启用' ? '停用' : '启用'
    db.prepare('UPDATE bom SET status = ?, updated_at = datetime(\'now\',\'localtime\') WHERE id = ?').run(newStatus, id)
    return true
  }
}

module.exports = handlers
