import { ElMessage } from 'element-plus'

const isElectron = typeof window !== 'undefined' && !!window.electronAPI

async function safeInvoke(channel, ...args) {
  if (isElectron) {
    // Electron 模式：走 IPC
    const parts = channel.split(':')
    let target = window.electronAPI
    for (const part of parts) {
      target = target[part]
    }
    const result = await target(...args)
    if (!result) return null
    if (result.success === false) {
      ElMessage.error(result.message || '操作失败')
      throw new Error(result.message)
    }
    return result.data !== undefined ? result.data : result
  } else {
    // Web 模式：走 HTTP API
    const [namespace, method] = channel.split(':')
    const res = await fetch(`/api/${namespace}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(typeof args[0] === 'object' ? (args[0] || {}) : { id: args[0] })
    })
    const result = await res.json()
    if (result.success === false) {
      ElMessage.error(result.message || '操作失败')
      throw new Error(result.message)
    }
    return result.data !== undefined ? result.data : result
  }
}

// 下载文件辅助函数
export function downloadFile(base64Data, fileName) {
  const binaryStr = atob(base64Data)
  const bytes = new Uint8Array(binaryStr.length)
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i)
  }
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// 读取文件为 base64
export function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const base64 = reader.result.split(',')[1]
      resolve(base64)
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export default safeInvoke
