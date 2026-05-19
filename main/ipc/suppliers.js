const { getDb } = require('../database/connection')

function generateCode(db) {
  const row = db.prepare("SELECT code FROM suppliers ORDER BY id DESC LIMIT 1").get()
  if (!row) return 'S000001'
  const num = parseInt(row.code.slice(1)) + 1
  return 'S' + String(num).padStart(6, '0')
}

const handlers = {
  'suppliers:list': (params = {}) => {
    const db = getDb()
    const { keyword = '', status = '', page = 1, pageSize = 20 } = params
    let where = 'WHERE 1=1'
    const binds = []
    if (keyword) {
      where += ' AND (name LIKE ? OR code LIKE ?)'
      const like = `%${keyword}%`
      binds.push(like, like)
    }
    if (status) { where += ' AND status = ?'; binds.push(status) }
    const total = db.prepare(`SELECT COUNT(*) as cnt FROM suppliers ${where}`).get(...binds).cnt
    const data = db.prepare(`SELECT * FROM suppliers ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...binds, pageSize, (page - 1) * pageSize)
    return { data, total }
  },

  'suppliers:get': (params) => {
    const id = typeof params === 'object' ? params.id : params
    return getDb().prepare('SELECT * FROM suppliers WHERE id = ?').get(id)
  },

  'suppliers:listAll': () => getDb().prepare("SELECT id, code, name FROM suppliers WHERE status = '启用' ORDER BY code").all(),

  'suppliers:create': (data) => {
    const db = getDb()
    const code = data.code || generateCode(db)
    const result = db.prepare('INSERT INTO suppliers (code, name, contact_person, contact_phone, address, remark) VALUES (?, ?, ?, ?, ?, ?)').run(code, data.name, data.contact_person || '', data.contact_phone || '', data.address || '', data.remark || '')
    return { id: result.lastInsertRowid, code }
  },

  'suppliers:update': (params) => {
    const { id, ...data } = params
    getDb().prepare('UPDATE suppliers SET name=?, contact_person=?, contact_phone=?, address=?, status=?, remark=? WHERE id=?').run(data.name, data.contact_person || '', data.contact_phone || '', data.address || '', data.status || '启用', data.remark || '', id)
    return true
  },

  'suppliers:remove': (params) => {
    const id = typeof params === 'object' ? params.id : params
    const db = getDb()
    const ref = db.prepare('SELECT COUNT(*) as cnt FROM purchase_orders WHERE supplier_id = ?').get(id)
    if (ref.cnt > 0) throw new Error('该供应商已被采购单引用，无法删除')
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(id)
    return true
  },

  'suppliers:importData': (rows) => {
    const db = getDb()
    let success = 0
    const errors = []
    const insert = db.prepare('INSERT INTO suppliers (code, name, contact_person, contact_phone, address, remark) VALUES (?, ?, ?, ?, ?, ?)')
    db.transaction(() => {
      for (let i = 0; i < rows.length; i++) {
        try {
          const row = rows[i]
          if (!row.name) { errors.push({ row: i + 1, reason: '名称为必填项' }); continue }
          insert.run(row.code || generateCode(db), row.name, row.contact_person || '', row.contact_phone || '', row.address || '', row.remark || '')
          success++
        } catch (e) { errors.push({ row: i + 1, reason: e.message }) }
      }
    })()
    return { success, errors }
  }
}

module.exports = handlers
