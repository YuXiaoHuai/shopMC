<template>
  <div>
    <div class="page-header">
      <h2>产品库存预警</h2>
    </div>

    <div class="table-wrapper">
      <el-table :data="alerts" v-loading="loading" stripe>
        <el-table-column prop="code" label="产品编码" width="120" />
        <el-table-column prop="name" label="产品名称" min-width="150" />
        <el-table-column prop="spec" label="规格" width="120" />
        <el-table-column prop="unit" label="单位" width="80" />
        <el-table-column prop="current_qty" label="当前库存" width="120">
          <template #default="{ row }">
            <span :class="{ 'text-danger': row.current_qty < 0 }">{{ row.current_qty }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="safety_stock" label="安全库存" width="100" />
        <el-table-column label="缺口" width="100">
          <template #default="{ row }">
            <span class="text-danger">{{ (row.current_qty - row.safety_stock).toFixed(2) }}</span>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="!loading && alerts.length === 0" description="暂无产品库存预警" />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import safeInvoke from '@/api'

const alerts = ref([])
const loading = ref(false)

onMounted(async () => {
  loading.value = true
  try {
    const result = await safeInvoke('productInventory:alerts')
    alerts.value = result || []
  } finally { loading.value = false }
})
</script>
