<template>
  <div>
    <div class="page-header">
      <h2>产品出入库记录</h2>
    </div>

    <div class="search-bar">
      <el-select v-model="query.changeType" placeholder="变动类型" clearable style="width: 120px" @change="fetchList">
        <el-option label="入库" value="入库" />
        <el-option label="出库" value="出库" />
        <el-option label="调整" value="调整" />
        <el-option label="退货" value="退货" />
      </el-select>
      <el-date-picker v-model="dateRange" type="daterange" value-format="YYYY-MM-DD" start-placeholder="开始日期" end-placeholder="结束日期" @change="onDateChange" />
      <el-button type="primary" @click="fetchList">搜索</el-button>
    </div>

    <div class="table-wrapper">
      <el-table :data="list" v-loading="loading" stripe>
        <el-table-column prop="operate_time" label="操作时间" width="170" />
        <el-table-column prop="product_name" label="产品名称" min-width="150" />
        <el-table-column prop="change_type" label="变动类型" width="100">
          <template #default="{ row }">
            <el-tag :type="row.change_type === '入库' || row.change_type === '退货' ? 'success' : 'danger'" size="small">{{ row.change_type }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="quantity" label="变动数量" width="100">
          <template #default="{ row }">
            <span :class="row.quantity > 0 ? 'text-success' : 'text-danger'">{{ row.quantity > 0 ? '+' : '' }}{{ row.quantity }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="before_qty" label="变动前" width="100" />
        <el-table-column prop="after_qty" label="变动后" width="100" />
        <el-table-column prop="related_order_no" label="关联单据" width="140" />
        <el-table-column prop="related_order_type" label="单据类型" width="100" />
        <el-table-column prop="remark" label="备注" min-width="120" />
      </el-table>
      <div class="pagination-wrapper">
        <el-pagination background layout="total, prev, pager, next" :total="total" :page-size="query.pageSize" v-model:current-page="query.page" @current-change="fetchList" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import safeInvoke from '@/api'

const list = ref([])
const total = ref(0)
const loading = ref(false)
const dateRange = ref(null)
const query = reactive({ changeType: '', startDate: '', endDate: '', page: 1, pageSize: 20 })

function onDateChange(val) {
  query.startDate = val ? val[0] : ''
  query.endDate = val ? val[1] : ''
  fetchList()
}

async function fetchList() {
  loading.value = true
  try {
    const result = await safeInvoke('productInventory:records', { ...query })
    list.value = result.data || []
    total.value = result.total || 0
  } finally { loading.value = false }
}

onMounted(fetchList)
</script>
