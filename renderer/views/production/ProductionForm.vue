<template>
  <div>
    <div class="page-header">
      <h2>创建生产工单</h2>
      <el-button @click="$router.back()">返回</el-button>
    </div>

    <el-card>
      <el-form :model="form" label-width="100px" ref="formRef" :rules="rules">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="产品" prop="product_id">
              <el-select v-model="form.product_id" filterable placeholder="选择产品" style="width: 100%" @change="onProductChange">
                <el-option v-for="p in products" :key="p.id" :label="`${p.code} - ${p.name}`" :value="p.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="生产数量" prop="quantity">
              <el-input-number v-model="form.quantity" :min="1" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="BOM配方">
              <el-select v-model="form.bom_id" placeholder="选择BOM" style="width: 100%" clearable>
                <el-option v-for="b in boms" :key="b.id" :label="`V${b.version}`" :value="b.id" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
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
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import safeInvoke from '@/api'

const router = useRouter()
const products = ref([])
const boms = ref([])
const formRef = ref(null)
const submitting = ref(false)
const form = reactive({ product_id: null, quantity: 1, bom_id: null, remark: '' })
const rules = {
  product_id: [{ required: true, message: '请选择产品', trigger: 'change' }],
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }]
}

async function onProductChange() {
  form.bom_id = null
  if (!form.product_id) { boms.value = []; return }
  const result = await safeInvoke('bom:list', { productId: form.product_id, status: '启用' })
  boms.value = result?.data || result || []
}

async function handleSubmit() {
  await formRef.value.validate()
  submitting.value = true
  try {
    await safeInvoke('production:create', { ...form })
    ElMessage.success('创建成功')
    router.push('/production/list')
  } finally { submitting.value = false }
}

onMounted(async () => {
  const result = await safeInvoke('products:listAll')
  products.value = result || []
})
</script>
