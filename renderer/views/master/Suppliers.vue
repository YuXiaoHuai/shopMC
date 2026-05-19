<template>
  <div>
    <div class="page-header">
      <h2>供应商管理</h2>
      <el-button type="primary" @click="openDialog()">新增供应商</el-button>
    </div>

    <div class="search-bar">
      <el-input v-model="query.keyword" placeholder="搜索名称/编码" clearable style="width: 240px" @clear="fetchList" @keyup.enter="fetchList" />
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
        <el-table-column prop="contact_person" label="联系人" width="100" />
        <el-table-column prop="contact_phone" label="联系电话" width="130" />
        <el-table-column prop="address" label="地址" min-width="150" />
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

    <el-dialog v-model="dialogVisible" :title="form.id ? '编辑供应商' : '新增供应商'" width="600px" destroy-on-close>
      <el-form :model="form" label-width="100px" ref="formRef" :rules="rules">
        <el-form-item label="名称" prop="name"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="联系人"><el-input v-model="form.contact_person" /></el-form-item>
        <el-form-item label="联系电话"><el-input v-model="form.contact_phone" /></el-form-item>
        <el-form-item label="地址"><el-input v-model="form.address" /></el-form-item>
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
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import safeInvoke from '@/api'

const list = ref([])
const total = ref(0)
const loading = ref(false)
const query = reactive({ keyword: '', status: '', page: 1, pageSize: 20 })

const dialogVisible = ref(false)
const submitting = ref(false)
const formRef = ref(null)
const form = reactive({ id: null, name: '', contact_person: '', contact_phone: '', address: '', status: '启用', remark: '' })
const rules = { name: [{ required: true, message: '请输入名称', trigger: 'blur' }] }

async function fetchList() {
  loading.value = true
  try {
    const result = await safeInvoke('suppliers:list', { ...query })
    const data = result
    list.value = data.data || []
    total.value = data.total || 0
  } finally {
    loading.value = false
  }
}

function openDialog(row) {
  if (row) { Object.assign(form, row) } else {
    Object.assign(form, { id: null, name: '', contact_person: '', contact_phone: '', address: '', status: '启用', remark: '' })
  }
  dialogVisible.value = true
}

async function handleSubmit() {
  await formRef.value.validate()
  submitting.value = true
  try {
    if (form.id) { await safeInvoke('suppliers:update', { ...form }) } else { await safeInvoke('suppliers:create', { ...form }) }
    ElMessage.success('操作成功')
    dialogVisible.value = false
    fetchList()
  } finally { submitting.value = false }
}

async function handleDelete(id) {
  await safeInvoke('suppliers:remove', id)
  ElMessage.success('删除成功')
  fetchList()
}

onMounted(fetchList)
</script>
