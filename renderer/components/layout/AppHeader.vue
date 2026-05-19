<template>
  <div style="background: #001529; color: #fff; display: flex; align-items: center; justify-content: space-between; padding: 0 20px; height: 56px; min-height: 56px; flex-shrink: 0">
    <div style="display: flex; align-items: center; gap: 12px">
      <el-icon class="collapse-btn" style="font-size: 20px; cursor: pointer" @click="$emit('toggle-collapse')">
        <component :is="collapsed ? Expand : Fold" />
      </el-icon>
      <img :src="logoUrl" alt="logo" style="height: 32px; width: auto; margin-right: 4px" />
      <span style="font-size: 18px; font-weight: 600; letter-spacing: 2px">库房进销存管理系统</span>
    </div>
    <div style="display: flex; align-items: center; gap: 20px">
      <el-popover placement="bottom" :width="400" trigger="click">
        <template #reference>
          <el-badge :value="alertCount" :hidden="alertCount === 0" :max="99">
            <el-icon style="font-size: 20px; cursor: pointer">
              <Bell />
            </el-icon>
          </el-badge>
        </template>
        <div>
          <div style="font-weight: 600; margin-bottom: 8px">库存预警</div>
          <el-table :data="alerts" size="small" max-height="300" v-if="alerts.length > 0">
            <el-table-column prop="name" label="名称" />
            <el-table-column prop="current_qty" label="当前库存" width="90" />
            <el-table-column prop="safety_stock" label="安全库存" width="90" />
          </el-table>
          <el-empty v-else description="暂无预警" :image-size="60" />
          <div style="text-align: center; margin-top: 8px">
            <el-button link type="primary" @click="$router.push('/inventory/alerts')">查看原材料预警</el-button>
            <el-button link type="primary" @click="$router.push('/inventory/product-alerts')">查看产品预警</el-button>
          </div>
        </div>
      </el-popover>
      <span style="font-size: 13px; color: rgba(255,255,255,0.65)">v1.0.0</span>
    </div>
  </div>
</template>

<style scoped>
.collapse-btn {
  color: #fff;
}
.collapse-btn:hover {
  opacity: 0.8;
}
</style>

<script setup>
import { ref, onMounted } from 'vue'
import { Expand, Fold, Bell } from '@element-plus/icons-vue'
import logoUrl from '@/assets/ssyp.png'
import safeInvoke from '@/api'

defineProps({
  collapsed: Boolean
})
defineEmits(['toggle-collapse'])

const alertCount = ref(0)
const alerts = ref([])

onMounted(async () => {
  try {
    const [matAlerts, prodAlerts] = await Promise.all([
      safeInvoke('inventory:alerts'),
      safeInvoke('productInventory:alerts')
    ])
    const matList = Array.isArray(matAlerts) ? matAlerts : []
    const prodList = Array.isArray(prodAlerts) ? prodAlerts : []
    alerts.value = matList
    alertCount.value = matList.length + prodList.length
  } catch (e) {
    // 静默处理
  }
})
</script>
