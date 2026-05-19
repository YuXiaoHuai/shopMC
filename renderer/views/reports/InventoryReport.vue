<template>
  <div>
    <div class="page-header">
      <h2>库存报表</h2>
      <el-button type="primary" @click="exportExcel">导出Excel</el-button>
    </div>

    <el-row :gutter="16" style="margin-bottom: 16px">
      <el-col :span="8">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 24px; font-weight: 600; color: #409eff">{{ report.summary?.length || 0 }}</div>
            <div style="color: #909399">物料类别数</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 24px; font-weight: 600; color: #67c23a">{{ totalValue }}</div>
            <div style="color: #909399">库存总价值</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 24px; font-weight: 600; color: #f56c6c">{{ report.alerts?.length || 0 }}</div>
            <div style="color: #909399">预警物料数</div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card style="margin-bottom: 16px">
      <template #header><span>分类汇总</span></template>
      <el-table :data="report.summary || []" size="small" stripe>
        <el-table-column prop="category" label="物料类别" />
        <el-table-column prop="count" label="物料种类" width="100" />
        <el-table-column prop="total_value" label="库存价值" width="120">
          <template #default="{ row }">{{ row.total_value?.toFixed(2) }}</template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card>
      <template #header><span>库存明细</span></template>
      <el-table :data="report.details || []" size="small" stripe max-height="400">
        <el-table-column prop="code" label="编码" width="120" />
        <el-table-column prop="name" label="名称" min-width="150" />
        <el-table-column prop="spec" label="规格" width="100" />
        <el-table-column prop="unit" label="单位" width="60" />
        <el-table-column prop="current_qty" label="库存" width="80" />
        <el-table-column prop="price" label="单价" width="80" />
        <el-table-column prop="value" label="价值" width="100">
          <template #default="{ row }">{{ row.value?.toFixed(2) }}</template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import safeInvoke, { downloadFile } from '@/api'

const report = ref({ summary: [], details: [], alerts: [] })

const totalValue = computed(() => {
  return (report.value.summary || []).reduce((sum, s) => sum + (s.total_value || 0), 0).toFixed(2)
})

async function fetchReport() {
  const result = await safeInvoke('reports:inventory', {})
  report.value = result || {}
}

async function exportExcel() {
  const result = await safeInvoke('excel:exportData', { type: 'inventory', params: {} })
  if (result) {
    downloadFile(result.data, result.fileName)
    ElMessage.success('导出成功')
  }
}

onMounted(fetchReport)
</script>
