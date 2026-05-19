<template>
  <div>
    <div class="page-header">
      <h2>采购退货</h2>
      <el-button type="primary" @click="openCreateDialog">创建退货单</el-button>
    </div>

    <div class="search-bar">
      <el-input v-model="query.keyword" placeholder="搜索退货单号/原单号" clearable style="width: 240px" @clear="fetchList" @keyup.enter="fetchList" />
      <el-button type="primary" @click="fetchList">搜索</el-button>
    </div>

    <div class="table-wrapper">
      <el-table :data="list" v-loading="loading" stripe>
        <el-table-column prop="order_no" label="退货单号" width="140" />
        <el-table-column prop="original_order_no" label="原采购单号" width="140" />
        <el-table-column prop="reason" label="退货原因" min-width="150" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === '已完成' ? 'success' : 'warning'" size="small">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="170" />
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="viewDetail(row.id)">查看</el-button>
            <el-button v-if="row.status === '待处理'" link type="success" @click="handleComplete(row.id)">完成</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrapper">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" v-model:current-page="query.page" @current-change="fetchList" />
      </div>
    </div>

    <el-dialog v-model="detailVisible" title="退货单详情" width="600px">
      <el-descriptions :column="2" border v-if="detail">
        <el-descriptions-item label="退货单号">{{ detail.order_no }}</el-descriptions-item>
        <el-descriptions-item label="原单号">{{ detail.original_order_no }}</el-descriptions-item>
        <el-descriptions-item label="退货原因">{{ detail.reason }}</el-descriptions-item>
        <el-descriptions-item label="状态">{{ detail.status }}</el-descriptions-item>
      </el-descriptions>
      <el-table :data="detail?.items || []" size="small" style="margin-top: 16px">
        <el-table-column prop="material_name" label="物料名称" />
        <el-table-column prop="unit" label="单位" width="80" />
        <el-table-column prop="quantity" label="退货数量" width="100" />
      </el-table>
    </el-dialog>

    <el-dialog v-model="createVisible" title="创建采购退货单" width="600px">
      <el-form :model="createForm" label-width="100px">
        <el-form-item label="原采购单" prop="original_order_id">
          <el-select v-model="createForm.original_order_id" filterable placeholder="选择采购单" style="width: 100%" @change="onOrderChange">
            <el-option v-for="o in purchaseOrders" :key="o.id" :label="`${o.order_no} - ${o.supplier_name}`" :value="o.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="退货原因"><el-input v-model="createForm.reason" /></el-form-item>
        <el-form-item label="退货明细">
          <el-table :data="createForm.items" size="small">
            <el-table-column prop="material_name" label="物料" />
            <el-table-column prop="unit" label="单位" width="80" />
            <el-table-column label="可退数量" width="100">
              <template #default="{ row }">{{ row.maxQty }}</template>
            </el-table-column>
            <el-table-column label="退货数量" width="120">
              <template #default="{ row }">
                <el-input-number v-model="row.quantity" :min="0" :max="row.maxQty" size="small" style="width: 100%" />
              </template>
            </el-table-column>
          </el-table>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate" :loading="submitting">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import safeInvoke from '@/api'

const list = ref([])
const total = ref(0)
const loading = ref(false)
const query = reactive({ type: '采购退货', keyword: '', page: 1, pageSize: 20 })

const detailVisible = ref(false)
const detail = ref(null)
const createVisible = ref(false)
const purchaseOrders = ref([])
const createForm = reactive({ original_order_id: null, original_order_no: '', reason: '', items: [] })
const submitting = ref(false)

async function fetchList() {
  loading.value = true
  try {
    const result = await safeInvoke('returns:list', { ...query })
    list.value = result.data || []
    total.value = result.total || 0
  } finally { loading.value = false }
}

async function viewDetail(id) {
  const result = await safeInvoke('returns:get', id)
  detail.value = result
  detailVisible.value = true
}

async function openCreateDialog() {
  const result = await safeInvoke('purchase:list', { status: '已完成', pageSize: 100 })
  purchaseOrders.value = result.data || []
  Object.assign(createForm, { original_order_id: null, original_order_no: '', reason: '', items: [] })
  createVisible.value = true
}

async function onOrderChange(orderId) {
  const order = purchaseOrders.value.find(o => o.id === orderId)
  createForm.original_order_no = order ? order.order_no : ''
  if (!orderId) { createForm.items = []; return }
  const result = await safeInvoke('purchase:get', orderId)
  createForm.items = (result.items || []).map(i => ({
    material_id: i.material_id, material_name: i.material_name, unit: i.unit,
    quantity: 0, maxQty: i.received_qty
  }))
}

async function submitCreate() {
  const items = createForm.items.filter(i => i.quantity > 0)
  if (items.length === 0) { ElMessage.warning('请输入退货数量'); return }
  submitting.value = true
  try {
    await safeInvoke('returns:create', { type: '采购退货', ...createForm, items })
    ElMessage.success('创建成功')
    createVisible.value = false
    fetchList()
  } finally { submitting.value = false }
}

async function handleComplete(id) {
  await ElMessageBox.confirm('确定完成退货？', '确认')
  await safeInvoke('returns:complete', id)
  ElMessage.success('退货完成')
  fetchList()
}

onMounted(fetchList)
</script>
