<template>
  <div>
    <div class="page-header">
      <h2>生产工单列表</h2>
      <el-button type="primary" @click="openCreateDialog">新增工单</el-button>
    </div>

    <div class="search-bar">
      <el-input v-model="query.keyword" placeholder="搜索工单号/产品" clearable style="width: 240px" @clear="fetchList" @keyup.enter="fetchList" />
      <el-select v-model="query.status" placeholder="状态" clearable style="width: 120px" @change="fetchList">
        <el-option label="待领料" value="待领料" />
        <el-option label="生产中" value="生产中" />
        <el-option label="已完工" value="已完工" />
        <el-option label="已取消" value="已取消" />
      </el-select>
      <el-button type="primary" @click="fetchList">搜索</el-button>
    </div>

    <div class="table-wrapper">
      <el-table :data="list" v-loading="loading" stripe row-key="id" @expand-change="onExpandChange">
        <el-table-column type="expand">
          <template #default="{ row }">
            <div style="padding: 12px 48px" v-loading="row._loading">
              <h4 style="margin: 0 0 8px">物料明细</h4>
              <el-table :data="row._materials || []" size="small" border>
                <el-table-column prop="material_name" label="物料名称" />
                <el-table-column prop="unit" label="单位" width="80" />
                <el-table-column prop="required_qty" label="需求量" width="100" />
                <el-table-column prop="actual_qty" label="已领量" width="100" />
                <el-table-column prop="remaining_qty" label="待领量" width="100" />
              </el-table>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="order_no" label="工单号" width="140" />
        <el-table-column prop="product_name" label="产品" min-width="150" />
        <el-table-column prop="quantity" label="生产数量" width="100" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="170" />
        <el-table-column prop="completed_at" label="完工时间" width="170" />
        <el-table-column label="操作" width="260" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="viewDetail(row.id)">查看</el-button>
            <el-button v-if="(row.status === '待领料' || row.status === '生产中') && row.has_pending_pick" link type="warning" @click="openPickDialog(row)">领料</el-button>
            <el-button v-if="row.status !== '已完工' && row.status !== '已取消' && !row.has_pending_pick" link type="success" @click="handleComplete(row.id)">完工</el-button>
            <el-button v-if="row.status === '待领料' || row.status === '生产中'" link type="danger" @click="handleCancel(row.id)">取消</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-wrapper">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" v-model:current-page="query.page" @current-change="fetchList" />
      </div>
    </div>

    <el-dialog v-model="detailVisible" title="工单详情" width="800px">
      <el-descriptions :column="2" border v-if="detail">
        <el-descriptions-item label="工单号">{{ detail.order_no }}</el-descriptions-item>
        <el-descriptions-item label="产品">{{ detail.product_name }}</el-descriptions-item>
        <el-descriptions-item label="生产数量">{{ detail.quantity }}</el-descriptions-item>
        <el-descriptions-item label="状态">{{ detail.status }}</el-descriptions-item>
      </el-descriptions>
      <h4 style="margin: 16px 0 8px">物料明细</h4>
      <el-table :data="detail?.materials || []" size="small">
        <el-table-column prop="material_name" label="物料名称" />
        <el-table-column prop="unit" label="单位" width="80" />
        <el-table-column prop="required_qty" label="需求量" width="100" />
        <el-table-column prop="actual_qty" label="已领量" width="100" />
        <el-table-column prop="remaining_qty" label="待领量" width="100" />
      </el-table>
    </el-dialog>

    <el-dialog v-model="pickVisible" title="领料" width="600px">
      <el-form label-width="100px">
        <el-form-item v-for="item in pickItems" :key="item.id" :label="item.material_name">
          <div style="display: flex; gap: 8px; align-items: center">
            <span>需求: {{ item.required_qty }} {{ item.unit }}</span>
            <span>已领: {{ item.actual_qty }}</span>
            <span>待领: {{ item.remaining_qty }}</span>
            <el-input-number v-model="item.pickQty" :min="0" :max="item.remaining_qty" size="small" />
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="pickVisible = false">取消</el-button>
        <el-button type="primary" @click="submitPick" :loading="submitting">确认领料</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="createVisible" title="新增工单" width="70%" destroy-on-close>
      <el-form :model="createForm" label-width="100px" ref="createFormRef" :rules="createRules">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="产品" prop="product_id">
              <el-select v-model="createForm.product_id" filterable placeholder="选择产品" style="width: 100%" @change="onCreateProductChange">
                <el-option v-for="p in products" :key="p.id" :label="`${p.code} - ${p.name}`" :value="p.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="生产数量" prop="quantity">
              <el-input-number v-model="createForm.quantity" :min="1" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="BOM配方">
              <el-select v-model="createForm.bom_id" placeholder="选择BOM" style="width: 100%" clearable>
                <el-option v-for="b in boms" :key="b.id" :label="`V${b.version}`" :value="b.id" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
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
const pickVisible = ref(false);
const pickItems = ref([]);
const pickOrderId = ref(null);
const submitting = ref(false);

const products = ref([]);
const boms = ref([]);
const createVisible = ref(false);
const createFormRef = ref(null);
const createForm = reactive({ product_id: null, quantity: 1, bom_id: null, remark: '' });
const createRules = {
  product_id: [{ required: true, message: '请选择产品', trigger: 'change' }],
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }]
};

function statusType(status) {
  const map = { 待领料: 'warning', 生产中: '', 已完工: 'success', 已取消: 'info' };
  return map[status] || '';
}

async function onExpandChange(row, expandedRows) {
  if (expandedRows.includes(row) && !row._materials) {
    row._loading = true;
    try {
      const result = await safeInvoke('production:get', row.id);
      row._materials = result?.materials || [];
    } finally {
      row._loading = false;
    }
  }
}

async function fetchList() {
  loading.value = true;
  try {
    const result = await safeInvoke('production:list', { ...query });
    list.value = result.data || [];
    total.value = result.total || 0;
  } finally {
    loading.value = false;
  }
}

async function viewDetail(id) {
  const result = await safeInvoke('production:get', id);
  detail.value = result;
  detailVisible.value = true;
}

function openPickDialog(row) {
  pickOrderId.value = row.id;
  safeInvoke('production:get', row.id).then((result) => {
    pickItems.value = (result.materials || []).map((item) => ({ ...item, pickQty: 0 }));
    pickVisible.value = true;
  });
}

async function submitPick() {
  const items = pickItems.value.filter((item) => item.pickQty > 0).map((item) => ({ materialId: item.id, quantity: item.pickQty }));
  if (items.length === 0) {
    ElMessage.warning('请输入领料数量');
    return;
  }
  submitting.value = true;
  try {
    await safeInvoke('production:pickMaterials', { orderId: pickOrderId.value, items });
    ElMessage.success('领料成功');
    pickVisible.value = false;
    fetchList();
  } finally {
    submitting.value = false;
  }
}

async function handleComplete(id) {
  await ElMessageBox.confirm('确定完工？', '确认');
  await safeInvoke('production:complete', id);
  ElMessage.success('完工成功');
  fetchList();
}

async function handleCancel(id) {
  await ElMessageBox.confirm('确定取消该生产工单？', '确认');
  await safeInvoke('production:cancel', id);
  ElMessage.success('已取消');
  fetchList();
}

async function openCreateDialog() {
  const result = await safeInvoke('products:listAll');
  products.value = result || [];
  Object.assign(createForm, { product_id: null, quantity: 1, bom_id: null, remark: '' });
  boms.value = [];
  createVisible.value = true;
}

async function onCreateProductChange() {
  createForm.bom_id = null;
  if (!createForm.product_id) {
    boms.value = [];
    return;
  }
  const result = await safeInvoke('bom:list', { productId: createForm.product_id, status: '启用' });
  boms.value = result?.data || result || [];
}

async function handleCreateSubmit() {
  await createFormRef.value.validate();
  submitting.value = true;
  try {
    await safeInvoke('production:create', { ...createForm });
    ElMessage.success('创建成功');
    createVisible.value = false;
    fetchList();
  } finally {
    submitting.value = false;
  }
}

onMounted(fetchList);
</script>
