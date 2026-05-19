// 纯 Web 模式启动脚本（不依赖 Electron）
const { initDatabase } = require('./database/connection')
const { startServer } = require('./server')

console.log('[Boot] 初始化数据库...')
initDatabase()

console.log('[Boot] 启动 HTTP 服务器...')
startServer().then(() => {
  console.log('[Boot] 服务就绪，等待连接...')
})
