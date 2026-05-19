<template>
  <div>
    <div class="page-header">
      <h2>销售单列表</h2>
      <el-button type="primary" @click="openCreateDialog">新增销售单</el-button>
    </div>

    <div class="search-bar">
      <el-input v-model="query.keyword" placeholder="搜索单号/客户" clearable style="width: 240px" @clear="fetchList" @keyup.enter="fetchList" />
      <el-select v-model="query.status" placeholder="状态" clearable style="width: 120px" @change="fetchList">
        <el-option label="待发货" value="待发货" />
        <el-option label="已发货" value="已发货" />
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
                <el-table-column prop="product_name" label="产品名称" />
                <el-table-column prop="spec" label="规格" width="200" />
                <el-table-column prop="unit" label="单位" width="80" />
                <el-table-column prop="quantity" label="销售数量" width="100" />
                <el-table-column prop="price" label="单价" width="100" />
                <el-table-column prop="amount" label="金额" width="100" />
                <el-table-column prop="shipped_qty" label="已发货" width="100" />
              </el-table>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="order_no" label="销售单号" width="140" />
        <el-table-column prop="customer_name" label="客户" min-width="150" />
        <el-table-column prop="order_date" label="创建日期" width="120" />
        <el-table-column prop="ship_date" label="发货时间" width="170" />
        <el-table-column prop="total_amount" label="总金额" width="120" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="viewDetail(row.id)">查看</el-button>
            <el-button v-if="row.status === '待发货' || row.status === '已发货'" link type="warning" @click="openShipDialog(row)">发货</el-button>
            <el-button v-if="row.status === '已发货'" link type="success" @click="handleComplete(row.id)">完成</el-button>
            <el-button v-if="row.status === '待发货' || row.status === '已发货'" link type="danger" @click="handleCancel(row.id)">取消</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrapper">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" v-model:current-page="query.page" @current-change="fetchList" />
      </div>
    </div>

    <el-dialog v-model="detailVisible" title="销售单详情" width="800px">
      <el-descriptions :column="2" border v-if="detail">
        <el-descriptions-item label="销售单号">{{ detail.order_no }}</el-descriptions-item>
        <el-descriptions-item label="客户">{{ detail.customer_name }}</el-descriptions-item>
        <el-descriptions-item label="创建日期">{{ detail.order_date }}</el-descriptions-item>
        <el-descriptions-item label="总金额">{{ detail.total_amount }}</el-descriptions-item>
        <el-descriptions-item label="发货目的地">{{ detail.destination }}</el-descriptions-item>
        <el-descriptions-item label="收货人">{{ detail.contact_person }} {{ detail.contact_phone }}</el-descriptions-item>
      </el-descriptions>
      <el-table :data="detail?.items || []" size="small" style="margin-top: 16px">
        <el-table-column prop="product_name" label="产品" />
        <el-table-column prop="unit" label="单位" width="80" />
        <el-table-column prop="quantity" label="销售数量" width="100" />
        <el-table-column prop="price" label="单价" width="100" />
        <el-table-column prop="amount" label="金额" width="100" />
        <el-table-column prop="shipped_qty" label="已发货" width="100" />
      </el-table>
    </el-dialog>

    <el-dialog v-model="shipVisible" title="发货" width="600px">
      <el-form label-width="100px">
        <el-form-item v-for="item in shipItems" :key="item.id" :label="item.product_name">
          <div style="display: flex; gap: 8px; align-items: center">
            <span>待发: {{ item.quantity - item.shipped_qty }}</span>
            <el-input-number v-model="item.shipQty" :min="0" :max="item.quantity - item.shipped_qty" size="small" />
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="shipVisible = false">取消</el-button>
        <el-button type="primary" @click="submitShip" :loading="submitting">确认发货</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="createVisible" title="新增销售单" width="70%" destroy-on-close>
      <el-form :model="createForm" label-width="100px" ref="createFormRef" :rules="createRules">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="客户" prop="customer_id">
              <el-select v-model="createForm.customer_id" filterable placeholder="选择客户" style="width: 100%">
                <el-option v-for="c in customers" :key="c.id" :label="`${c.code} - ${c.name}`" :value="c.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="创建日期" prop="order_date">
              <el-date-picker v-model="createForm.order_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="发货日期">
              <el-date-picker v-model="createForm.delivery_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">发货信息</el-divider>
        <el-row :gutter="20">
          <el-col :span="8"><el-form-item label="目的地"><el-input v-model="createForm.destination" /></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="收货人"><el-input v-model="createForm.contact_person" /></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="联系电话"><el-input v-model="createForm.contact_phone" /></el-form-item></el-col>
        </el-row>
        <el-form-item label="详细地址"><el-input v-model="createForm.address" /></el-form-item>

        <el-divider content-position="left">销售明细</el-divider>
        <el-form-item label="产品明细">
          <el-button type="primary" size="small" @click="addCreateItem">添加产品</el-button>
          <el-table :data="createForm.items" size="small" style="margin-top: 8px" show-summary :summary-method="getCreateSummary">
            <el-table-column label="产品" min-width="220">
              <template #default="{ row }">
                <el-select v-model="row.product_id" filterable placeholder="选择产品" style="width: 100%" size="small" @change="onCreateProductChange(row)">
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
              <template #default="{ $index }"><el-button link type="danger" @click="createForm.items.splice($index, 1)">删除</el-button></template>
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
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import safeInvoke from '@/api';

const list = ref([]);
const total = ref(0);
const loading = ref(false);
const query = reactive({ keyword: '', status: '', page: 1, pageSize: 20 });

const detailVisible = ref(false);
const detail = ref(null);
const shipVisible = ref(false);
const shipItems = ref([]);
const shipOrderId = ref(null);
const submitting = ref(false);

const customers = ref([]);
const products = ref([]);
const createVisible = ref(false);
const createFormRef = ref(null);
const createForm = reactive({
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
const createRules = {
  customer_id: [{ required: true, message: '请选择客户', trigger: 'change' }],
  order_date: [{ required: true, message: '请选择日期', trigger: 'change' }]
};

function statusType(status) {
  const map = { 待发货: 'warning', 已发货: '', 已完成: 'success', 已取消: 'info' };
  return map[status] || '';
}

async function onExpandChange(row, expandedRows) {
  if (expandedRows.includes(row) && !row._items) {
    row._loading = true;
    try {
      const result = await safeInvoke('sales:get', row.id);
      row._items = result?.items || [];
    } finally {
      row._loading = false;
    }
  }
}

async function handleCancel(id) {
  await ElMessageBox.confirm('确定取消该销售单？已发货的产品将回库。', '确认');
  await safeInvoke('sales:cancel', id);
  ElMessage.success('已取消');
  fetchList();
}

async function fetchList() {
  loading.value = true;
  try {
    const result = await safeInvoke('sales:list', { ...query });
    list.value = result.data || [];
    total.value = result.total || 0;
  } finally {
    loading.value = false;
  }
}

async function viewDetail(id) {
  const result = await safeInvoke('sales:get', id);
  detail.value = result;
  detailVisible.value = true;
}

function openShipDialog(row) {
  shipOrderId.value = row.id;
  safeInvoke('sales:get', row.id).then((result) => {
    shipItems.value = (result.items || []).map((item) => ({ ...item, shipQty: 0 }));
    shipVisible.value = true;
  });
}

async function submitShip() {
  const items = shipItems.value.filter((item) => item.shipQty > 0).map((item) => ({ itemId: item.id, quantity: item.shipQty }));
  if (items.length === 0) {
    ElMessage.warning('请输入发货数量');
    return;
  }
  submitting.value = true;
  try {
    await safeInvoke('sales:ship', { orderId: shipOrderId.value, items });
    ElMessage.success('发货成功');
    shipVisible.value = false;
    fetchList();
  } finally {
    submitting.value = false;
  }
}

async function handleComplete(id) {
  await ElMessageBox.confirm('确定完成？', '确认');
  await safeInvoke('sales:complete', id);
  ElMessage.success('已完成');
  fetchList();
}

async function openCreateDialog() {
  const [c, p] = await Promise.all([safeInvoke('customers:listAll'), safeInvoke('products:listAll')]);
  customers.value = c || [];
  products.value = p || [];
  Object.assign(createForm, {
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
  createVisible.value = true;
}

function addCreateItem() {
  createForm.items.push({ product_id: null, quantity: 1, price: 0, unit: '', product_name: '', spec: '' });
}

function onCreateProductChange(row) {
  const product = products.value.find((item) => item.id === row.product_id);
  if (product) {
    row.unit = product.unit;
    row.product_name = product.name;
    row.spec = product.spec;
    row.price = product.price || 0;
  }
}

function getCreateSummary({ columns, data }) {
  return columns.map((column, index) => {
    if (index === 0) return '合计';
    if (index === 4) {
      return data.reduce((sum, row) => sum + (row.quantity || 0) * (row.price || 0), 0).toFixed(2);
    }
    return '';
  });
}

async function handleCreateSubmit() {
  await createFormRef.value.validate();
  if (createForm.items.length === 0) {
    ElMessage.warning('请添加销售明细');
    return;
  }
  submitting.value = true;
  try {
    await safeInvoke('sales:create', JSON.parse(JSON.stringify(createForm)));
    ElMessage.success('创建成功');
    createVisible.value = false;
    fetchList();
  } finally {
    submitting.value = false;
  }
}

onMounted(fetchList);
</script>
