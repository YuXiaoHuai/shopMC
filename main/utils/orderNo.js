const { getDb } = require('../database/connection')

function generateOrderNo(prefix) {
  const db = getDb()
  const row = db.prepare('UPDATE order_sequences SET current_no = current_no + 1 WHERE prefix = ? RETURNING current_no').get(prefix)
  if (!row) throw new Error(`Unknown order prefix: ${prefix}`)
  const no = String(row.current_no).padStart(6, '0')
  return `${prefix}${no}`
}

module.exports = { generateOrderNo }
