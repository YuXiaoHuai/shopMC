<template>
  <div>
    <div class="page-header">
      <h2>工作台</h2>
    </div>

    <el-row :gutter="16" style="margin-bottom: 20px">
      <el-col :span="6">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 28px; font-weight: 600; color: #409eff">{{ summary.totalMaterials }}</div>
            <div style="color: #909399; margin-top: 8px">物料种类</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 28px; font-weight: 600; color: #e6a23c">{{ summary.lowStockCount }}</div>
            <div style="color: #909399; margin-top: 8px">原材料预警</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 28px; font-weight: 600; color: #f56c6c">{{ summary.negativeStockCount }}</div>
            <div style="color: #909399; margin-top: 8px">负库存</div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover">
          <div style="text-align: center">
            <div style="font-size: 28px; font-weight: 600; color: #67c23a">{{ prodSummary.lowStockCount || 0 }}</div>
            <div style="color: #909399; margin-top: 8px">产品预警</div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16">
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>快捷操作</span>
          </template>
          <el-space wrap>
            <el-button type="primary" @click="$router.push('/purchase/create')">创建采购单</el-button>
            <el-button type="success" @click="$router.push('/production/create')">创建生产工单</el-button>
            <el-button type="warning" @click="$router.push('/sales/create')">创建销售单</el-button>
            <el-button @click="$router.push('/inventory/stock')">库存查询</el-button>
          </el-space>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <span>库存预警</span>
          </template>
          <div v-if="alerts.length === 0" style="color: #909399; text-align: center; padding: 20px">暂无预警</div>
          <el-table v-else :data="alerts" size="small" max-height="200">
            <el-table-column prop="name" label="物料名称" />
            <el-table-column prop="current_qty" label="当前库存" width="100" />
            <el-table-column prop="safety_stock" label="安全库存" width="100" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import safeInvoke from '@/api'

const summary = ref({ totalMaterials: 0, lowStockCount: 0, negativeStockCount: 0, pendingOrders: 0 })
const prodSummary = ref({ totalProducts: 0, lowStockCount: 0, negativeStockCount: 0 })
const alerts = ref([])

onMounted(async () => {
  try {
    const [s, ps, a] = await Promise.all([
      safeInvoke('inventory:dashboardSummary'),
      safeInvoke('productInventory:dashboardSummary'),
      safeInvoke('inventory:alerts')
    ])
    summary.value = s || summary.value
    prodSummary.value = ps || prodSummary.value
    alerts.value = a || []
  } catch (e) {
    // 静默
  }
})
</script>
