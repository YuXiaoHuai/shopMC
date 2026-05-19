const { getDb } = require('../database/connection')

function acquireLock(resourceType, resourceId) {
  const db = getDb()
  const existing = db.prepare(
    'SELECT * FROM locks WHERE resource_type = ? AND resource_id = ?'
  ).get(resourceType, resourceId)

  if (existing) {
    const expiresAt = new Date(existing.expires_at)
    if (expiresAt > new Date()) {
      return { locked: false, message: '该单据正在被编辑中' }
    }
    // 过期锁，可以抢夺
    db.prepare('DELETE FROM locks WHERE id = ?').run(existing.id)
  }

  const lockedAt = new Date().toISOString().slice(0, 19).replace('T', ' ')
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ')

  db.prepare(
    'INSERT INTO locks (resource_type, resource_id, locked_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(resourceType, resourceId, lockedAt, expiresAt)

  return { locked: true }
}

function releaseLock(resourceType, resourceId) {
  const db = getDb()
  db.prepare('DELETE FROM locks WHERE resource_type = ? AND resource_id = ?').run(resourceType, resourceId)
}

function sweepExpiredLocks() {
  const db = getDb()
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
  const expired = db.prepare('DELETE FROM locks WHERE expires_at < ? RETURNING *').all(now)
  for (const lock of expired) {
    db.prepare(
      'INSERT INTO audit_log (table_name, record_id, action, remark) VALUES (?, ?, ?, ?)'
    ).run('locks', lock.id, 'lock_expired', `锁超时释放: ${lock.resource_type}#${lock.resource_id}`)
  }
}

module.exports = { acquireLock, releaseLock, sweepExpiredLocks }
