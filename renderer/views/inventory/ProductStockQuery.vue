<template>
  <div>
    <div class="page-header">
      <h2>产品库存查询</h2>
    </div>

    <div class="search-bar">
      <el-input v-model="query.keyword" placeholder="搜索产品名称/编码" clearable style="width: 240px" @clear="fetchList" @keyup.enter="fetchList" />
      <el-checkbox v-model="query.belowSafety" @change="fetchList">仅显示低于安全库存</el-checkbox>
      <el-button type="primary" @click="fetchList">搜索</el-button>
    </div>

    <div class="table-wrapper">
      <el-table :data="list" v-loading="loading" stripe>
        <el-table-column prop="product_code" label="产品编码" width="120" />
        <el-table-column prop="product_name" label="产品名称" min-width="150" />
        <el-table-column prop="current_qty" label="当前库存" width="120">
          <template #default="{ row }">
            <span :class="{ 'text-danger': row.current_qty < 0 }">{{ row.current_qty }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="spec" label="规格" width="120" />
        <el-table-column prop="unit" label="单位" width="80" />
        <el-table-column prop="safety_stock" label="安全库存" width="100" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag v-if="row.current_qty < 0" type="danger" size="small">负库存</el-tag>
            <el-tag v-else-if="row.safety_stock > 0 && row.current_qty < row.safety_stock" type="warning" size="small">低于安全</el-tag>
            <el-tag v-else type="success" size="small">正常</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="last_updated" label="最后更新" width="170" />
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openAdjustDialog(row)">调整</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrapper">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" v-model:current-page="query.page" @current-change="fetchList" />
      </div>
    </div>

    <el-dialog v-model="adjustVisible" title="库存调整" width="400px">
      <el-form label-width="100px">
        <el-form-item label="产品">{{ adjustForm.productName }}</el-form-item>
        <el-form-item label="当前库存">{{ adjustForm.currentQty }}</el-form-item>
        <el-form-item label="调整数量">
          <el-input-number v-model="adjustForm.quantity" style="width: 100%" />
          <div style="color: #909399; font-size: 12px">正数增加，负数减少</div>
        </el-form-item>
        <el-form-item label="原因"><el-input v-model="adjustForm.reason" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="adjustVisible = false">取消</el-button>
        <el-button type="primary" @click="submitAdjust" :loading="submitting">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import safeInvoke from '@/api'

const list = ref([])
const total = ref(0)
const loading = ref(false)
const query = reactive({ keyword: '', belowSafety: false, page: 1, pageSize: 20 })

const adjustVisible = ref(false)
const adjustForm = reactive({ productId: null, productName: '', currentQty: 0, quantity: 0, reason: '' })
const submitting = ref(false)

async function fetchList() {
  loading.value = true
  try {
    const result = await safeInvoke('productInventory:list', { ...query })
    list.value = result.data || []
    total.value = result.total || 0
  } finally { loading.value = false }
}

function openAdjustDialog(row) {
  Object.assign(adjustForm, { productId: row.product_id, productName: row.product_name, currentQty: row.current_qty, quantity: 0, reason: '' })
  adjustVisible.value = true
}

async function submitAdjust() {
  if (adjustForm.quantity === 0) { ElMessage.warning('调整数量不能为0'); return }
  submitting.value = true
  try {
    await safeInvoke('productInventory:adjust', { ...adjustForm })
    ElMessage.success('调整成功')
    adjustVisible.value = false
    fetchList()
  } finally { submitting.value = false }
}

onMounted(fetchList)
</script>
