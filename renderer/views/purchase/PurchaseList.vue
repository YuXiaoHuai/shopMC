<template>
  <div>
    <div class="page-header">
      <h2>采购单列表</h2>
      <el-button type="primary" @click="openCreateDialog">新增采购单</el-button>
    </div>

    <div class="search-bar">
      <el-input v-model="query.keyword" placeholder="搜索单号/供应商" clearable style="width: 240px" @clear="fetchList" @keyup.enter="fetchList" />
      <el-select v-model="query.status" placeholder="状态" clearable style="width: 120px" @change="fetchList">
        <el-option label="待到货" value="待到货" />
        <el-option label="部分到货" value="部分到货" />
        <el-option label="已完成" value="已完成" />
        <el-option label="已取消" value="已取消" />
      </el-select>
      <el-button type="primary" @click="fetchList">搜索</el-button>
    </div>

    <div class="table-wrapper">
      <el-table :data="list" v-loading="loading" stripe row-key="id" @expand-change="onExpandChange">
        <el-table-column type="expand">
          <template #default="{ row }">
            <div style="padding: 12px 48px" v-loading="row._loading">
              <el-table :data="row._items || []" size="small" border>
                <el-table-column prop="material_name" label="物料名称" />
                <el-table-column prop="spec" label="规格" width="100" />
                <el-table-column prop="unit" label="单位" width="80" />
                <el-table-column prop="quantity" label="采购数量" width="100" />
                <el-table-column prop="price" label="单价" width="100" />
                <el-table-column prop="amount" label="金额" width="100" />
                <el-table-column prop="received_qty" label="已到货" width="100" />
              </el-table>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="order_no" label="采购单号" width="140" />
        <el-table-column prop="supplier_name" label="供应商" min-width="150" />
        <el-table-column prop="order_date" label="创建日期" width="120" />
        <el-table-column prop="expected_date" label="预计到货" width="120" />
        <el-table-column prop="total_amount" label="总金额" width="120" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="viewDetail(row.id)">查看</el-button>
            <el-button v-if="row.status === '待到货' || row.status === '部分到货'" link type="success" @click="openReceiveDialog(row)">到货</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrapper">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" v-model:current-page="query.page" @current-change="fetchList" />
      </div>
    </div>

    <el-dialog v-model="detailVisible" title="采购单详情" width="800px">
      <el-descriptions :column="2" border v-if="detail">
        <el-descriptions-item label="采购单号">{{ detail.order_no }}</el-descriptions-item>
        <el-descriptions-item label="供应商">{{ detail.supplier_name }}</el-descriptions-item>
        <el-descriptions-item label="创建日期">{{ detail.order_date }}</el-descriptions-item>
        <el-descriptions-item label="预计到货">{{ detail.expected_date }}</el-descriptions-item>
        <el-descriptions-item label="总金额">{{ detail.total_amount }}</el-descriptions-item>
        <el-descriptions-item label="状态">{{ detail.status }}</el-descriptions-item>
      </el-descriptions>
      <el-table :data="detail?.items || []" size="small" style="margin-top: 16px">
        <el-table-column prop="material_name" label="物料名称" />
        <el-table-column prop="spec" label="规格" width="100" />
        <el-table-column prop="unit" label="单位" width="80" />
        <el-table-column prop="quantity" label="采购数量" width="100" />
        <el-table-column prop="price" label="单价" width="100" />
        <el-table-column prop="amount" label="金额" width="100" />
        <el-table-column prop="received_qty" label="已到货" width="100" />
      </el-table>
    </el-dialog>

    <el-dialog v-model="receiveVisible" title="到货入库" width="600px">
      <el-form label-width="100px">
        <el-form-item v-for="item in receiveItems" :key="item.id" :label="item.material_name">
          <div style="display: flex; gap: 8px; align-items: center">
            <span>待到货: {{ item.quantity - item.received_qty }}</span>
            <el-input-number v-model="item.receiveQty" :min="0" :max="item.quantity - item.received_qty" size="small" />
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="receiveVisible = false">取消</el-button>
        <el-button type="primary" @click="submitReceive" :loading="submitting">确认到货</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="createVisible" title="新增采购单" width="70%" destroy-on-close>
      <el-form :model="createForm" label-width="100px" ref="createFormRef" :rules="createRules">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="供应商" prop="supplier_id">
              <el-select v-model="createForm.supplier_id" filterable placeholder="选择供应商" style="width: 100%">
                <el-option v-for="s in suppliers" :key="s.id" :label="`${s.code} - ${s.name}`" :value="s.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="创建日期" prop="order_date">
              <el-date-picker v-model="createForm.order_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="预计到货">
              <el-date-picker v-model="createForm.expected_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="采购明细">
          <el-button type="primary" size="small" @click="addCreateItem">添加物料</el-button>
          <el-table :data="createForm.items" size="small" style="margin-top: 8px" show-summary :summary-method="getCreateSummary">
            <el-table-column label="物料" min-width="200">
              <template #default="{ row }">
                <el-select v-model="row.material_id" filterable placeholder="选择物料" style="width: 100%" size="small" @change="onCreateMaterialChange(row)">
                  <el-option v-for="m in materials" :key="m.id" :label="`${m.code} - ${m.name}`" :value="m.id" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="单位" width="80">
              <template #default="{ row }">{{ row.unit }}</template>
            </el-table-column>
            <el-table-column label="数量" width="120">
              <template #default="{ row }">
                <el-input-number v-model="row.quantity" :min="0" size="small" style="width: 100%" />
              </template>
            </el-table-column>
            <el-table-column label="单价" width="120">
              <template #default="{ row }">
                <el-input-number v-model="row.price" :min="0" :precision="2" size="small" style="width: 100%" />
              </template>
            </el-table-column>
            <el-table-column label="金额" width="100">
              <template #default="{ row }">{{ (row.quantity * row.price).toFixed(2) }}</template>
            </el-table-column>
            <el-table-column label="" width="60">
              <template #default="{ $index }">
                <el-button link type="danger" @click="createForm.items.splice($index, 1)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-form-item>

        <el-form-item label="备注"><el-input v-model="createForm.remark" type="textarea" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" @click="handleCreateSubmit" :loading="submitting">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import safeInvoke from '@/api'

const list = ref([])
const total = ref(0)
const loading = ref(false)
const query = reactive({ keyword: '', status: '', page: 1, pageSize: 20 })

const detailVisible = ref(false)
const detail = ref(null)
const receiveVisible = ref(false)
const receiveItems = ref([])
const receiveOrderId = ref(null)
const submitting = ref(false)

const suppliers = ref([])
const allMaterials = ref([])
const createVisible = ref(false)
const createFormRef = ref(null)
const createForm = reactive({
  supplier_id: null,
  order_date: new Date().toISOString().slice(0, 10),
  expected_date: '',
  items: [],
  remark: ''
})
const createRules = {
  supplier_id: [{ required: true, message: '请选择供应商', trigger: 'change' }],
  order_date: [{ required: true, message: '请选择日期', trigger: 'change' }]
}

// 根据选择的供应商过滤物料
const materials = computed(() => {
  if (!createForm.supplier_id) return []
  return allMaterials.value.filter(m => m.supplier_id === createForm.supplier_id)
})

function statusType(status) {
  const map = { '待到货': 'warning', '部分到货': '', '已完成': 'success', '已取消': 'info' }
  return map[status] || ''
}

async function onExpandChange(row, expandedRows) {
  if (expandedRows.includes(row) && !row._items) {
    row._loading = true
    try {
      const result = await safeInvoke('purchase:get', row.id)
      row._items = result?.items || []
    } finally {
      row._loading = false
    }
  }
}

async function fetchList() {
  loading.value = true
  try {
    const result = await safeInvoke('purchase:list', { ...query })
    list.value = result.data || []
    total.value = result.total || 0
  } finally { loading.value = false }
}

async function viewDetail(id) {
  const result = await safeInvoke('purchase:get', id)
  detail.value = result
  detailVisible.value = true
}

function openReceiveDialog(row) {
  receiveOrderId.value = row.id
  safeInvoke('purchase:get', row.id).then(result => {
    receiveItems.value = (result.items || []).map(i => ({ ...i, receiveQty: 0 }))
    receiveVisible.value = true
  })
}

async function submitReceive() {
  const items = receiveItems.value.filter(i => i.receiveQty > 0).map(i => ({ itemId: i.id, quantity: i.receiveQty }))
  if (items.length === 0) { ElMessage.warning('请输入到货数量'); return }
  submitting.value = true
  try {
    await safeInvoke('purchase:receive', { orderId: receiveOrderId.value, items })
    ElMessage.success('到货入库成功')
    receiveVisible.value = false
    fetchList()
  } finally { submitting.value = false }
}

async function openCreateDialog() {
  const [s, m] = await Promise.all([
    safeInvoke('suppliers:listAll'),
    safeInvoke('materials:listAll')
  ])
  suppliers.value = s || []
  allMaterials.value = m || []
  Object.assign(createForm, {
    supplier_id: null,
    order_date: new Date().toISOString().slice(0, 10),
    expected_date: '',
    items: [],
    remark: ''
  })
  createVisible.value = true
}

function addCreateItem() {
  if (!createForm.supplier_id) {
    ElMessage.warning('请先选择供应商')
    return
  }
  createForm.items.push({ material_id: null, quantity: 1, price: 0, unit: '', material_name: '', spec: '' })
}

function onCreateMaterialChange(row) {
  const m = materials.value.find(i => i.id === row.material_id)
  if (m) { row.unit = m.unit; row.material_name = m.name; row.spec = m.spec; row.price = m.price || 0 }
}

function getCreateSummary({ columns, data }) {
  return columns.map((col, index) => {
    if (index === 0) return '合计'
    if (index === 4) return data.reduce((sum, row) => sum + (row.quantity || 0) * (row.price || 0), 0).toFixed(2)
    return ''
  })
}

async function handleCreateSubmit() {
  await createFormRef.value.validate()
  if (createForm.items.length === 0) { ElMessage.warning('请添加采购明细'); return }
  submitting.value = true
  try {
    await safeInvoke('purchase:create', JSON.parse(JSON.stringify(createForm)))
    ElMessage.success('创建成功')
    createVisible.value = false
    fetchList()
  } finally { submitting.value = false }
}

onMounted(fetchList)
</script>
