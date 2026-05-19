const fs = require('fs')
const path = require('path')
const { getDb } = require('../database/connection')
const { SCHEMA_VERSION } = require('../database/schema')

const TABLES = [
  'materials', 'products', 'suppliers', 'customers',
  'bom', 'bom_items',
  'purchase_orders', 'purchase_order_items', 'purchase_receiving',
  'work_orders', 'work_order_materials', 'material_picking',
  'sales_orders', 'sales_order_items', 'shipping_records',
  'return_orders', 'return_order_items',
  'inventory', 'inventory_records',
  'order_sequences', 'audit_log'
]

const handlers = {
  'migration:getInfo': () => {
    const db = getDb()
    const tables = []
    let totalRows = 0

    for (const name of TABLES) {
      const row = db.prepare(`SELECT COUNT(*) as cnt FROM ${name}`).get()
      tables.push({ name, count: row.cnt })
      totalRows += row.cnt
    }

    let dbPath
    try {
      dbPath = getDb().name
    } catch {
      dbPath = path.join(__dirname, '../../data/data.db')
    }
    let fileSize = 0
    try {
      fileSize = fs.statSync(dbPath).size
    } catch (e) {
      // 文件不存在时忽略
    }

    return { tables, totalRows, fileSize, schemaVersion: SCHEMA_VERSION }
  },

  'migration:exportData': () => {
    const db = getDb()
    const tables = {}

    for (const name of TABLES) {
      tables[name] = db.prepare(`SELECT * FROM ${name}`).all()
    }

    const data = {
      version: 1,
      exportTime: new Date().toISOString(),
      schemaVersion: SCHEMA_VERSION,
      tables
    }

    return { data, tableCount: TABLES.length }
  },

  'migration:importData': ({ fileData }) => {
    if (!fileData) throw new Error('请提供文件数据')
    const raw = Buffer.from(fileData, 'base64').toString('utf-8')
    const data = JSON.parse(raw)

    if (!data.tables || typeof data.tables !== 'object') {
      throw new Error('无效的备份文件格式')
    }

    if (data.schemaVersion && data.schemaVersion > SCHEMA_VERSION) {
      throw new Error(`备份文件版本 (${data.schemaVersion}) 高于当前系统版本 (${SCHEMA_VERSION})，无法导入`)
    }

    const db = getDb()
    let importedTables = 0

    db.transaction(() => {
      db.pragma('foreign_keys = OFF')

      // 清空所有表（反序，避免 FK 冲突）
      for (let i = TABLES.length - 1; i >= 0; i--) {
        db.prepare(`DELETE FROM ${TABLES[i]}`).run()
      }

      // 按顺序插入数据
      for (const name of TABLES) {
        const rows = data.tables[name]
        if (!Array.isArray(rows) || rows.length === 0) continue

        // 获取列名（从第一条数据）
        const columns = Object.keys(rows[0])
        const placeholders = columns.map(() => '?').join(', ')
        const colNames = columns.join(', ')
        const stmt = db.prepare(`INSERT INTO ${name} (${colNames}) VALUES (${placeholders})`)

        for (const row of rows) {
          stmt.run(...columns.map(c => row[c] ?? null))
        }

        importedTables++
      }

      // 清除残留锁
      db.prepare('DELETE FROM locks').run()

      db.pragma('foreign_keys = ON')
    })()

    return { importedTables }
  }
}

module.exports = handlers
