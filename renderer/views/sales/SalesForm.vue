<template>
  <div>
    <div class="page-header">
      <h2>创建销售单</h2>
      <el-button @click="$router.back()">返回</el-button>
    </div>

    <el-card>
      <el-form :model="form" label-width="100px" ref="formRef" :rules="rules">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="客户" prop="customer_id">
              <el-select v-model="form.customer_id" filterable placeholder="选择客户" style="width: 100%">
                <el-option v-for="c in customers" :key="c.id" :label="`${c.code} - ${c.name}`" :value="c.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="创建日期" prop="order_date">
              <el-date-picker v-model="form.order_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="发货日期">
              <el-date-picker v-model="form.delivery_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">发货信息</el-divider>
        <el-row :gutter="20">
          <el-col :span="8"><el-form-item label="目的地"><el-input v-model="form.destination" /></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="收货人"><el-input v-model="form.contact_person" /></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="联系电话"><el-input v-model="form.contact_phone" /></el-form-item></el-col>
        </el-row>
        <el-form-item label="详细地址"><el-input v-model="form.address" /></el-form-item>

        <el-divider content-position="left">销售明细</el-divider>
        <el-form-item label="产品明细">
          <el-button type="primary" size="small" @click="addItem">添加产品</el-button>
          <el-table :data="form.items" size="small" style="margin-top: 8px" show-summary :summary-method="getSummary">
            <el-table-column label="产品" min-width="220">
              <template #default="{ row }">
                <el-select v-model="row.product_id" filterable placeholder="选择产品" style="width: 100%" size="small" @change="onProductChange(row)">
                  <el-option v-for="p in products" :key="p.id" :label="`${p.code} - ${p.name}`" :value="p.id" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="单位" width="80"><template #default="{ row }">{{ row.unit }}</template></el-table-column>
            <el-table-column label="数量" width="120">
              <template #default="{ row }"><el-input-number v-model="row.quantity" :min="0" size="small" style="width: 100%" /></template>
            </el-table-column>
            <el-table-column label="单价" width="120">
              <template #default="{ row }"><el-input-number v-model="row.price" :min="0" :precision="2" size="small" style="width: 100%" /></template>
            </el-table-column>
            <el-table-column label="金额" width="100"><template #default="{ row }">{{ (row.quantity * row.price).toFixed(2) }}</template></el-table-column>
            <el-table-column label="" width="60">
              <template #default="{ $index }"><el-button link type="danger" @click="form.items.splice($index, 1)">删除</el-button></template>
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
import { ref, reactive, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import safeInvoke from '@/api';

const router = useRouter();
const customers = ref([]);
const products = ref([]);
const formRef = ref(null);
const submitting = ref(false);
const form = reactive({
  customer_id: null,
  order_date: new Date().toISOString().slice(0, 10),
  delivery_date: '',
  destination: '',
  contact_person: '',
  contact_phone: '',
  address: '',
  items: [],
  remark: ''
});
const rules = {
  customer_id: [{ required: true, message: '请选择客户', trigger: 'change' }],
  order_date: [{ required: true, message: '请选择日期', trigger: 'change' }]
};

function addItem() {
  form.items.push({ product_id: null, quantity: 1, price: 0, unit: '', product_name: '', spec: '' });
}

function onProductChange(row) {
  const product = products.value.find((item) => item.id === row.product_id);
  if (product) {
    row.unit = product.unit;
    row.product_name = product.name;
    row.spec = product.spec;
    row.price = product.price || 0;
  }
}

function getSummary({ columns, data }) {
  return columns.map((column, index) => {
    if (index === 0) return '合计';
    if (index === 4) {
      return data.reduce((sum, row) => sum + (row.quantity || 0) * (row.price || 0), 0).toFixed(2);
    }
    return '';
  });
}

async function handleSubmit() {
  await formRef.value.validate();
  if (form.items.length === 0) {
    ElMessage.warning('请添加销售明细');
    return;
  }
  submitting.value = true;
  try {
    await safeInvoke('sales:create', JSON.parse(JSON.stringify(form)));
    ElMessage.success('创建成功');
    router.push('/sales/list');
  } finally {
    submitting.value = false;
  }
}

onMounted(async () => {
  const [c, p] = await Promise.all([safeInvoke('customers:listAll'), safeInvoke('products:listAll')]);
  customers.value = c || [];
  products.value = p || [];
});
</script>
