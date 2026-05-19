<template>
  <div>
    <div class="page-header">
      <h2>原材料管理</h2>
      <div>
        <el-button @click="downloadTemplate">下载模板</el-button>
        <el-button type="success" @click="importExcel">导入Excel</el-button>
        <el-button type="warning" @click="exportExcel">导出Excel</el-button>
        <el-button type="primary" @click="openDialog()">新增原材料</el-button>
      </div>
    </div>

    <div class="search-bar">
      <el-input v-model="query.keyword" placeholder="搜索名称/编码/规格" clearable style="width: 240px" @clear="fetchList" @keyup.enter="fetchList" />
      <el-select v-model="query.status" placeholder="状态" clearable style="width: 120px" @change="fetchList">
        <el-option label="启用" value="启用" />
        <el-option label="停用" value="停用" />
      </el-select>
      <el-button type="primary" @click="fetchList">搜索</el-button>
    </div>

    <div class="table-wrapper">
      <el-table :data="list" v-loading="loading" stripe>
        <el-table-column prop="code" label="编码" width="120" />
        <el-table-column prop="name" label="名称" min-width="150" />
        <el-table-column prop="spec" label="规格型号" width="120" />
        <el-table-column prop="category" label="类别" width="100" />
        <el-table-column prop="unit" label="单位" width="80" />
        <el-table-column prop="price" label="参考单价" width="100" />
        <el-table-column prop="safety_stock" label="安全库存" width="100" />
        <el-table-column label="供应商" width="150">
          <template #default="{ row }">{{ supplierMap[row.supplier_id] || '' }}</template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="80">
          <template #default="{ row }">
            <el-tag :type="row.status === '启用' ? 'success' : 'info'" size="small">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-popconfirm title="确定删除？" @confirm="handleDelete(row.id)">
              <template #reference>
                <el-button link type="danger">删除</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrapper">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" v-model:current-page="query.page" @current-change="fetchList" />
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="form.id ? '编辑原材料' : '新增原材料'" width="600px" destroy-on-close>
      <el-form :model="form" label-width="100px" ref="formRef" :rules="rules">
        <el-form-item label="名称" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="规格型号"><el-input v-model="form.spec" /></el-form-item>
        <el-form-item label="类别"><el-input v-model="form.category" /></el-form-item>
        <el-form-item label="单位" prop="unit"><el-input v-model="form.unit" /></el-form-item>
        <el-form-item label="参考单价"><el-input-number v-model="form.price" :min="0" :precision="2" /></el-form-item>
        <el-form-item label="安全库存"><el-input-number v-model="form.safety_stock" :min="0" /></el-form-item>
        <el-form-item label="供应商">
          <el-select v-model="form.supplier_id" placeholder="请选择供应商" clearable filterable>
            <el-option v-for="s in supplierList" :key="s.id" :label="s.name" :value="s.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态"><el-switch v-model="form.status" active-value="启用" inactive-value="停用" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import safeInvoke, { downloadFile, readFileAsBase64 } from '@/api'

const list = ref([])
const total = ref(0)
const loading = ref(false)
const query = reactive({ keyword: '', status: '', page: 1, pageSize: 20 })

const supplierList = ref([])
const supplierMap = computed(() => {
  const map = {}
  supplierList.value.forEach(s => { map[s.id] = s.name })
  return map
})

const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref(null)
const form = reactive({ id: null, name: '', spec: '', category: '', unit: '', price: 0, safety_stock: 0, supplier_id: null, status: '启用', remark: '' })
const rules = {
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  unit: [{ required: true, message: '请输入单位', trigger: 'blur' }]
}

async function fetchList() {
  loading.value = true
  try {
    const result = await safeInvoke('materials:list', { ...query })
    const data = result
    list.value = data.data || []
    total.value = data.total || 0
  } finally {
    loading.value = false
  }
}

function openDialog(row) {
  if (row) {
    Object.assign(form, row)
  } else {
    Object.assign(form, { id: null, name: '', spec: '', category: '', unit: '', price: 0, safety_stock: 0, supplier_id: null, status: '启用', remark: '' })
  }
  dialogVisible.value = true
}

async function handleSubmit() {
  await formRef.value.validate()
  submitting.value = true
  try {
    if (form.id) {
      await safeInvoke('materials:update', { ...form })
    } else {
      await safeInvoke('materials:create', { ...form })
    }
    ElMessage.success('操作成功')
    dialogVisible.value = false
    fetchList()
  } finally {
    submitting.value = false
  }
}

async function handleDelete(id) {
  await safeInvoke('materials:remove', id)
  ElMessage.success('删除成功')
  fetchList()
}

async function downloadTemplate() {
  const result = await safeInvoke('excel:importTemplate', { type: 'materials' })
  if (result) {
    downloadFile(result.data, result.fileName)
    ElMessage.success('模板已下载')
  }
}

async function importExcel() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.xlsx,.xls'
  input.onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    const fileData = await readFileAsBase64(file)
    const result = await safeInvoke('excel:importData', { type: 'materials', fileData })
    if (result) {
      ElMessage.success('导入成功')
      fetchList()
    }
  }
  input.click()
}

async function exportExcel() {
  const result = await safeInvoke('excel:exportData', { type: 'materials', params: {} })
  if (result) {
    downloadFile(result.data, result.fileName)
    ElMessage.success('导出成功')
  }
}

onMounted(async () => {
  fetchList()
  const result = await safeInvoke('suppliers:listAll')
  supplierList.value = result
})
</script>
