<template>
  <div>
    <div class="page-header">
      <h2>数据迁移</h2>
    </div>

    <el-row :gutter="16" style="margin-bottom: 20px">
      <el-col :span="8">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 28px; font-weight: 600; color: #409eff">{{ info.totalRows }}</div>
            <div style="color: #909399; margin-top: 8px">总记录数</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 28px; font-weight: 600; color: #67c23a">{{ info.tables.length }}</div>
            <div style="color: #909399; margin-top: 8px">数据表数量</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 28px; font-weight: 600; color: #e6a23c">{{ formatSize(info.fileSize) }}</div>
            <div style="color: #909399; margin-top: 8px">数据库大小</div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16">
      <el-col :span="12">
        <el-card>
          <template #header>
            <span style="font-weight: 600">数据导出</span>
          </template>
          <div style="margin-bottom: 16px; color: #606266">
            将当前系统所有业务数据导出为 JSON 文件，可用于数据备份或迁移到其他电脑。
          </div>
          <el-table :data="info.tables" size="small" max-height="260" style="margin-bottom: 16px">
            <el-table-column prop="name" label="表名" />
            <el-table-column prop="count" label="记录数" width="100" align="right" />
          </el-table>
          <el-button type="primary" :loading="exporting" @click="handleExport" style="width: 100%">
            一键导出
          </el-button>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <span style="font-weight: 600">数据导入</span>
          </template>
          <el-alert type="warning" :closable="false" style="margin-bottom: 16px">
            <template #title>
              导入将<strong>覆盖</strong>当前系统的所有业务数据，此操作不可撤销。请确保已备份当前数据。
            </template>
          </el-alert>
          <div style="margin-bottom: 16px; color: #606266">
            选择从其他电脑导出的 JSON 备份文件，将数据恢复到当前系统。
          </div>
          <el-button type="danger" :loading="importing" @click="handleImport" style="width: 100%">
            选择文件导入
          </el-button>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import safeInvoke, { readFileAsBase64 } from '@/api'

const info = ref({ tables: [], totalRows: 0, fileSize: 0, schemaVersion: 1 })
const exporting = ref(false)
const importing = ref(false)

function formatSize(bytes) {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + units[i]
}

async function loadInfo() {
  try {
    const data = await safeInvoke('migration:getInfo')
    if (data) info.value = data
  } catch (e) {
    // 静默
  }
}

async function handleExport() {
  exporting.value = true
  try {
    const result = await safeInvoke('migration:exportData')
    if (result) {
      const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `进销存数据备份_${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      ElMessage.success('数据导出成功')
    }
  } catch (e) {
    ElMessage.error('导出失败：' + e.message)
  } finally {
    exporting.value = false
  }
}

async function handleImport() {
  try {
    await ElMessageBox.confirm(
      '导入操作将覆盖当前系统所有数据，且不可恢复。建议先导出当前数据作为备份。',
      '确认导入',
      { confirmButtonText: '确认导入', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }

  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json'
  input.onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    importing.value = true
    try {
      const fileData = await readFileAsBase64(file)
      await safeInvoke('migration:importData', { fileData })
      ElMessage.success('数据导入成功，页面将刷新')
      setTimeout(() => location.reload(), 1500)
    } catch (e) {
      ElMessage.error('导入失败：' + e.message)
    } finally {
      importing.value = false
    }
  }
  input.click()
}

onMounted(loadInfo)
</script>
