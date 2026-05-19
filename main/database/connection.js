const Database = require('better-sqlite3')
const path = require('path')
const { runMigrations } = require('./schema')

let db = null

function getDbPath() {
  return path.join(__dirname, '../../data/data.db')
}

function getDb() {
  if (!db) {
    const dbPath = getDbPath()
    // 确保目录存在
    const fs = require('fs')
    const dir = path.dirname(dbPath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    db = new Database(dbPath)
    db.pragma('journal_mode = WAL')
    db.pragma('busy_timeout = 5000')
    db.pragma('foreign_keys = ON')
  }
  return db
}

function initDatabase() {
  const database = getDb()
  runMigrations(database)
  return database
}

module.exports = { getDb, initDatabase }
