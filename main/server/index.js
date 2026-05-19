const express = require('express')
const cors = require('cors')
const path = require('path')
const apiRouter = require('./api')

const app = express()

app.use(cors())
app.use(express.json({ limit: '50mb' }))

// API 路由
app.use('/api', apiRouter)

// 静态文件托管（生产构建产物）
const distPath = path.join(__dirname, '../../out/renderer')
app.use(express.static(distPath))

// SPA 回退：非 API 请求都返回 index.html
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    res.sendFile(path.join(distPath, 'index.html'))
  } else {
    next()
  }
})

const PORT = process.env.PORT || 5174

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(PORT, '0.0.0.0', () => {
      // 获取局域网 IP
      const os = require('os')
      const interfaces = os.networkInterfaces()
      let lanIP = 'localhost'
      for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
          if (iface.family === 'IPv4' && !iface.internal) {
            lanIP = iface.address
            break
          }
        }
      }
      console.log(`[Server] HTTP 服务已启动`)
      console.log(`[Server] 本机访问: http://localhost:${PORT}`)
      console.log(`[Server] 局域网访问: http://${lanIP}:${PORT}`)
      resolve(server)
    })
  })
}

module.exports = { app, startServer }
