<template>
  <div>
    <div class="page-header">
      <h2>{{ isEdit ? '编辑采购单' : '创建采购单' }}</h2>
      <el-button @click="$router.back()">返回</el-button>
    </div>

    <el-card>
      <el-form :model="form" label-width="100px" ref="formRef" :rules="rules">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="供应商" prop="supplier_id">
              <el-select v-model="form.supplier_id" filterable placeholder="选择供应商" style="width: 100%">
                <el-option v-for="s in suppliers" :key="s.id" :label="`${s.code} - ${s.name}`" :value="s.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="创建日期" prop="order_date">
              <el-date-picker v-model="form.order_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="预计到货">
              <el-date-picker v-model="form.expected_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="采购明细">
          <el-button type="primary" size="small" @click="addItem">添加物料</el-button>
          <el-table :data="form.items" size="small" style="margin-top: 8px" show-summary :summary-method="getSummary">
            <el-table-column label="物料" min-width="200">
              <template #default="{ row }">
                <el-select v-model="row.material_id" filterable placeholder="选择物料" style="width: 100%" size="small" @change="onMaterialChange(row)">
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
                <el-button link type="danger" @click="form.items.splice($index, 1)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-form-item>

        <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" /></el-form-item>
      </el-form>

      <div style="text-align: right; margin-top: 16px">
        <el-button @click="$router.back()">取消</el-button>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">保存</el-button>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import safeInvoke from '@/api'

const route = useRoute()
const router = useRouter()
const isEdit = computed(() => !!route.params.id)

const suppliers = ref([])
const allMaterials = ref([])
const formRef = ref(null)
const submitting = ref(false)
const form = reactive({
  supplier_id: null,
  order_date: new Date().toISOString().slice(0, 10),
  expected_date: '',
  items: [],
  remark: ''
})
const rules = {
  supplier_id: [{ required: true, message: '请选择供应商', trigger: 'change' }],
  order_date: [{ required: true, message: '请选择日期', trigger: 'change' }]
}

// 根据选择的供应商过滤物料
const materials = computed(() => {
  if (!form.supplier_id) return []
  return allMaterials.value.filter(m => m.supplier_id === form.supplier_id)
})

function addItem() {
  if (!form.supplier_id) {
    ElMessage.warning('请先选择供应商')
    return
  }
  form.items.push({ material_id: null, quantity: 1, price: 0, unit: '', material_name: '', spec: '' })
}

function onMaterialChange(row) {
  const m = materials.value.find(i => i.id === row.material_id)
  if (m) { row.unit = m.unit; row.material_name = m.name; row.spec = m.spec; row.price = m.price || 0 }
}

function getSummary({ columns, data }) {
  return columns.map((col, index) => {
    if (index === 0) return '合计'
    if (index === 4) return data.reduce((sum, row) => sum + (row.quantity || 0) * (row.price || 0), 0).toFixed(2)
    return ''
  })
}

async function handleSubmit() {
  await formRef.value.validate()
  if (form.items.length === 0) { ElMessage.warning('请添加采购明细'); return }
  submitting.value = true
  try {
    await safeInvoke('purchase:create', JSON.parse(JSON.stringify(form)))
    ElMessage.success('创建成功')
    router.push('/purchase/list')
  } finally { submitting.value = false }
}

onMounted(async () => {
  const [s, m] = await Promise.all([
    safeInvoke('suppliers:listAll'),
    safeInvoke('materials:listAll')
  ])
  suppliers.value = s || []
  allMaterials.value = m || []
})
</script>
