const express = require('express')
const cors = require('cors')
const path = require('path')
const { ipcHandlers } = require('./ipc')

const app = express()
const PORT = process.env.API_PORT || 3001

app.use(cors())
app.use(express.json({ limit: '10mb' }))

// 静态文件服务（生产构建产物）
const rendererPath = path.join(__dirname, '../out/renderer')
app.use(express.static(rendererPath))

// 注册所有 IPC handler 为 HTTP API 路由
for (const [channel, handler] of Object.entries(ipcHandlers)) {
  const [namespace, method] = channel.split(':')
  app.post(`/api/${namespace}/${method}`, async (req, res) => {
    try {
      const result = await handler(req.body)
      res.json({ success: true, data: result })
    } catch (error) {
      res.json({ success: false, message: error.message })
    }
  })
}

// SPA fallback：非 API 路由返回 index.html
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, '../out/renderer/index.html'))
})

function startServer() {
  return new Promise((resolve) => {
    app.listen(PORT, () => {
      console.log(`[Server] API server running at http://localhost:${PORT}`)
      resolve()
    })
  })
}

module.exports = { app, startServer }
