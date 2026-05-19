<template>
  <div>
    <div class="page-header">
      <h2>BOM管理</h2>
      <el-button type="primary" @click="openDialog()">新增BOM</el-button>
    </div>

    <div class="search-bar">
      <el-select v-model="query.productId" placeholder="选择产品" clearable filterable style="width: 200px" @change="fetchList">
        <el-option v-for="p in products" :key="p.id" :label="p.name" :value="p.id" />
      </el-select>
      <el-select v-model="query.status" placeholder="状态" clearable style="width: 120px" @change="fetchList">
        <el-option label="启用" value="启用" />
        <el-option label="停用" value="停用" />
      </el-select>
      <el-button type="primary" @click="fetchList">搜索</el-button>
    </div>

    <div class="table-wrapper">
      <el-table :data="list" v-loading="loading" stripe>
        <el-table-column prop="product_code" label="产品编码" width="120" />
        <el-table-column prop="product_name" label="产品名称" min-width="150" />
        <el-table-column prop="version" label="版本" width="80" />
        <el-table-column prop="status" label="状态" width="80">
          <template #default="{ row }">
            <el-tag :type="row.status === '启用' ? 'success' : 'info'" size="small">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="170" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="viewDetail(row.id)">查看</el-button>
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-button link :type="row.status === '启用' ? 'warning' : 'success'" @click="toggleStatus(row)">{{ row.status === '启用' ? '停用' : '启用' }}</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrapper">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" v-model:current-page="query.page" @current-change="fetchList" />
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="700px" destroy-on-close>
      <el-form :model="form" label-width="100px" ref="formRef" :rules="rules">
        <el-form-item label="产品" prop="product_id">
          <el-select v-model="form.product_id" filterable placeholder="选择产品" style="width: 100%" :disabled="isViewMode || !!form.id">
            <el-option v-for="p in products" :key="p.id" :label="`${p.code} - ${p.name}`" :value="p.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="物料明细">
          <el-button v-if="!isViewMode" type="primary" size="small" @click="addMaterial">添加物料</el-button>
          <el-table :data="form.materials" size="small" style="margin-top: 8px">
            <el-table-column label="物料" min-width="200">
              <template #default="{ row }">
                <el-select v-model="row.material_id" filterable placeholder="选择物料" style="width: 100%" size="small" :disabled="isViewMode">
                  <el-option v-for="m in materials" :key="m.id" :label="`${m.code} - ${m.name}`" :value="m.id" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="用量" width="120">
              <template #default="{ row }">
                <el-input-number v-model="row.quantity" :min="0" size="small" style="width: 100%" :disabled="isViewMode" />
              </template>
            </el-table-column>
            <el-table-column v-if="!isViewMode" label="" width="60">
              <template #default="{ $index }">
                <el-button link type="danger" @click="form.materials.splice($index, 1)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-form-item>
        <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" :disabled="isViewMode" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">{{ isViewMode ? '关闭' : '取消' }}</el-button>
        <el-button v-if="!isViewMode" type="primary" @click="handleSubmit" :loading="submitting">确定</el-button>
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
const products = ref([])
const materials = ref([])
const query = reactive({ productId: '', status: '', page: 1, pageSize: 20 })

const dialogVisible = ref(false)
const isViewMode = ref(false)
const submitting = ref(false)
const formRef = ref(null)
const form = reactive({ id: null, product_id: null, materials: [], remark: '' })
const dialogTitle = computed(() => {
  if (isViewMode.value) return '查看BOM'
  return form.id ? '编辑BOM' : '新增BOM'
})
const rules = { product_id: [{ required: true, message: '请选择产品', trigger: 'change' }] }

async function fetchList() {
  loading.value = true
  try {
    const data = await safeInvoke('bom:list', { ...query })
    list.value = data.data || []
    total.value = data.total || 0
  } finally { loading.value = false }
}

async function loadOptions() {
  const [p, m] = await Promise.all([
    safeInvoke('products:listAll'),
    safeInvoke('materials:listAll')
  ])
  products.value = p || []
  materials.value = m || []
}

function addMaterial() {
  form.materials.push({ material_id: null, quantity: 1, remark: '' })
}

async function openDialog(row) {
  isViewMode.value = false
  await loadOptions()
  if (row) {
    const detail = await safeInvoke('bom:get', row.id)
    Object.assign(form, { id: detail.id, product_id: detail.product_id, materials: detail.materials || [], remark: detail.remark || '' })
  } else {
    Object.assign(form, { id: null, product_id: null, materials: [], remark: '' })
  }
  dialogVisible.value = true
}

async function viewDetail(id) {
  isViewMode.value = true
  await loadOptions()
  const detail = await safeInvoke('bom:get', id)
  Object.assign(form, { id: detail.id, product_id: detail.product_id, materials: detail.materials || [], remark: detail.remark || '' })
  dialogVisible.value = true
}

async function handleSubmit() {
  await formRef.value.validate()
  submitting.value = true
  try {
    if (form.id) {
      await safeInvoke('bom:update', JSON.parse(JSON.stringify(form)))
    } else {
      await safeInvoke('bom:create', JSON.parse(JSON.stringify(form)))
    }
    ElMessage.success('操作成功')
    dialogVisible.value = false
    fetchList()
  } finally { submitting.value = false }
}

async function toggleStatus(row) {
  await safeInvoke('bom:toggleStatus', row.id)
  ElMessage.success('操作成功')
  fetchList()
}

onMounted(fetchList)
</script>
