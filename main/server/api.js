const router = require('express').Router()
const { ipcHandlers } = require('../ipc')

// 遍历所有 handler，自动生成 REST API 路由
// IPC channel 格式: 'namespace:method' → HTTP 路由: POST /api/namespace/method
for (const [channel, handler] of Object.entries(ipcHandlers)) {
  const routePath = '/' + channel.replace(':', '/')

  router.post(routePath, async (req, res) => {
    try {
      const result = await handler(req.body)
      res.json({ success: true, data: result })
    } catch (error) {
      res.json({ success: false, message: error.message })
    }
  })
}

module.exports = router
