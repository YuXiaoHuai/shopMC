const { getDb } = require('../database/connection')
const { generateOrderNo } = require('../utils/orderNo')

function adjustInventory(db, materialId, materialName, quantity, changeType, orderNo, orderType) {
  let inv = db.prepare('SELECT * FROM inventory WHERE material_id = ?').get(materialId)
  if (!inv) {
    db.prepare('INSERT INTO inventory (material_id, current_qty) VALUES (?, 0)').run(materialId)
    inv = db.prepare('SELECT * FROM inventory WHERE material_id = ?').get(materialId)
  }
  const beforeQty = inv.current_qty
  const afterQty = beforeQty + quantity
  db.prepare('UPDATE inventory SET current_qty = ?, last_updated = datetime(\'now\',\'localtime\') WHERE material_id = ?').run(afterQty, materialId)
  db.prepare('INSERT INTO inventory_records (material_id, material_name, change_type, quantity, before_qty, after_qty, related_order_no, related_order_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(materialId, materialName, changeType, quantity, beforeQty, afterQty, orderNo, orderType)
}

function adjustProductInventory(db, productId, productName, quantity, changeType, orderNo, orderType) {
  let inv = db.prepare('SELECT * FROM product_inventory WHERE product_id = ?').get(productId)
  if (!inv) {
    db.prepare('INSERT INTO product_inventory (product_id, current_qty) VALUES (?, 0)').run(productId)
    inv = db.prepare('SELECT * FROM product_inventory WHERE product_id = ?').get(productId)
  }
  const beforeQty = inv.current_qty
  const afterQty = beforeQty + quantity
  db.prepare('UPDATE product_inventory SET current_qty = ?, last_updated = datetime(\'now\',\'localtime\') WHERE product_id = ?').run(afterQty, productId)
  db.prepare('INSERT INTO product_inventory_records (product_id, product_name, change_type, quantity, before_qty, after_qty, related_order_no, related_order_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(productId, productName, changeType, quantity, beforeQty, afterQty, orderNo, orderType)
}

const handlers = {
  'returns:list': (params = {}) => {
    const db = getDb()
    const { type = '', status = '', keyword = '', page = 1, pageSize = 20 } = params
    let where = 'WHERE 1=1'
    const binds = []
    if (type) { where += ' AND type = ?'; binds.push(type) }
    if (status) { where += ' AND status = ?'; binds.push(status) }
    if (keyword) { where += ' AND (order_no LIKE ? OR original_order_no LIKE ?)'; binds.push(`%${keyword}%`, `%${keyword}%`) }
    const total = db.prepare(`SELECT COUNT(*) as cnt FROM return_orders ${where}`).get(...binds).cnt
    const data = db.prepare(`SELECT * FROM return_orders ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...binds, pageSize, (page - 1) * pageSize)
    return { data, total }
  },

  'returns:get': (params) => {
    const id = typeof params === 'object' ? params.id : params
    const db = getDb()
    const order = db.prepare('SELECT * FROM return_orders WHERE id = ?').get(id)
    if (!order) return null
    order.items = db.prepare('SELECT * FROM return_order_items WHERE return_id = ?').all(id)
    return order
  },

  'returns:create': (data) => {
    const db = getDb()
    const prefix = data.type === '采购退货' ? 'PR' : 'SR'
    const orderNo = generateOrderNo(prefix)

    // 校验可退数量 - 采购退货
    if (data.type === '采购退货') {
      for (const item of (data.items || [])) {
        // 直接通过采购单ID查询已到货的物料明细
        const poItems = db.prepare(
          'SELECT poi.* FROM purchase_order_items poi WHERE poi.order_id = ? AND poi.material_id = ? AND poi.received_qty > 0'
        ).all(data.original_order_id, item.material_id)
        if (poItems.length === 0) throw new Error('原采购单明细不存在或未到货')
        const totalReceived = poItems.reduce((sum, poi) => sum + poi.received_qty, 0)
        const returnedQty = db.prepare(
          "SELECT COALESCE(SUM(roi.quantity), 0) as returned FROM return_order_items roi JOIN return_orders ro ON roi.return_id = ro.id WHERE ro.original_order_id = ? AND roi.material_id = ? AND ro.type = '采购退货' AND ro.status != '已作废'"
        ).get(data.original_order_id, item.material_id)
        if (totalReceived - returnedQty.returned < item.quantity) {
          throw new Error(`物料可退数量不足，可退: ${totalReceived - returnedQty.returned}`)
        }
      }
    }

    // 销售退货校验
    if (data.type === '销售退货') {
      for (const item of (data.items || [])) {
        const soItems = db.prepare(
          'SELECT soi.* FROM sales_order_items soi WHERE soi.order_id = ? AND soi.product_id = ?'
        ).all(data.original_order_id, item.material_id)
        if (soItems.length === 0) throw new Error('原销售单明细不存在')
        const totalShipped = soItems.reduce((sum, soi) => sum + soi.shipped_qty, 0)
        const returnedQty = db.prepare(
          "SELECT COALESCE(SUM(roi.quantity), 0) as returned FROM return_order_items roi JOIN return_orders ro ON roi.return_id = ro.id WHERE ro.original_order_id = ? AND roi.material_id = ? AND ro.type = '销售退货' AND ro.status != '已作废'"
        ).get(data.original_order_id, item.material_id)
        if (totalShipped - returnedQty.returned < item.quantity) {
          throw new Error(`产品可退数量不足，可退: ${totalShipped - returnedQty.returned}`)
        }
      }
    }

    const result = db.prepare('INSERT INTO return_orders (order_no, type, original_order_id, original_order_no, reason, remark) VALUES (?, ?, ?, ?, ?, ?)').run(orderNo, data.type, data.original_order_id, data.original_order_no, data.reason || '', data.remark || '')
    const returnId = result.lastInsertRowid

    const insertItem = db.prepare('INSERT INTO return_order_items (return_id, material_id, material_name, quantity, unit) VALUES (?, ?, ?, ?, ?)')
    db.transaction(() => {
      for (const item of (data.items || [])) {
        insertItem.run(returnId, item.material_id, item.material_name || '', item.quantity, item.unit || '')
      }
    })()

    return { id: returnId, orderNo }
  },

  'returns:complete': (params) => {
    const id = typeof params === 'object' ? params.id : params
    const db = getDb()
    const order = db.prepare('SELECT * FROM return_orders WHERE id = ?').get(id)
    if (!order) throw new Error('退货单不存在')
    if (order.status === '已完成') throw new Error('退货单已完成')

    db.transaction(() => {
      const items = db.prepare('SELECT * FROM return_order_items WHERE return_id = ?').all(id)

      for (const item of items) {
        if (order.type === '采购退货') {
          // 采购退货 = 原材料库存减少
          adjustInventory(db, item.material_id, item.material_name, -item.quantity, '退货', order.order_no, '退货单')
        } else {
          // 销售退货 = 产品库存增加
          adjustProductInventory(db, item.material_id, item.material_name, item.quantity, '退货', order.order_no, '退货单')
        }
      }

      db.prepare("UPDATE return_orders SET status = '已完成' WHERE id = ?").run(id)

      // 更新原单状态
      if (order.type === '采购退货') {
        db.prepare("UPDATE purchase_orders SET status = CASE WHEN status = '已完成' THEN '部分到货' ELSE status END WHERE id = ?").run(order.original_order_id)
      } else {
        db.prepare("UPDATE sales_orders SET status = CASE WHEN status = '已完成' THEN '已发货' ELSE status END WHERE id = ?").run(order.original_order_id)
      }
    })()

    return true
  }
}

module.exports = handlers
