<template>
  <div>
    <div class="page-header">
      <h2>生产报表</h2>
      <el-button type="primary" @click="exportExcel">导出Excel</el-button>
    </div>

    <div class="search-bar">
      <el-date-picker v-model="dateRange" type="daterange" value-format="YYYY-MM-DD" start-placeholder="开始日期" end-placeholder="结束日期" @change="onDateChange" />
      <el-button type="primary" @click="fetchReport">查询</el-button>
    </div>

    <el-card style="margin-bottom: 16px">
      <template #header><span>按产品汇总</span></template>
      <el-table :data="report.byProduct || []" size="small" stripe show-summary :summary-method="summaryMethod">
        <el-table-column prop="product_name" label="产品" min-width="200" />
        <el-table-column prop="order_count" label="工单数" width="100" />
        <el-table-column prop="total_qty" label="生产总量" width="120" />
      </el-table>
    </el-card>

    <el-card>
      <template #header><span>生产明细</span></template>
      <el-table :data="report.details || []" size="small" stripe max-height="400">
        <el-table-column prop="order_no" label="工单号" width="140" />
        <el-table-column prop="product_name" label="产品" min-width="150" />
        <el-table-column prop="quantity" label="数量" width="80" />
        <el-table-column prop="status" label="状态" width="80" />
        <el-table-column prop="created_at" label="创建时间" width="170" />
        <el-table-column prop="completed_at" label="完工时间" width="170" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import safeInvoke, { downloadFile } from '@/api'

const report = ref({ byProduct: [], details: [] })
const dateRange = ref(null)
const params = ref({})

function onDateChange(val) {
  params.value.startDate = val ? val[0] : ''
  params.value.endDate = val ? val[1] : ''
}

function summaryMethod({ columns, data }) {
  return columns.map((col, index) => {
    if (index === 0) return '合计'
    if (index === 1) return data.reduce((sum, r) => sum + (r.order_count || 0), 0)
    if (index === 2) return data.reduce((sum, r) => sum + (r.total_qty || 0), 0)
    return ''
  })
}

async function fetchReport() {
  const result = await safeInvoke('reports:production', params.value)
  report.value = result || {}
}

async function exportExcel() {
  const result = await safeInvoke('excel:exportData', { type: 'production', params: params.value })
  if (result) {
    downloadFile(result.data, result.fileName)
    ElMessage.success('导出成功')
  }
}

onMounted(fetchReport)
</script>
