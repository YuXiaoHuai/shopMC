<template>
  <div style="height: 100vh; display: flex; flex-direction: column">
    <AppHeader :collapsed="collapsed" @toggle-collapse="collapsed = !collapsed" />
    <div style="flex: 1; display: flex; overflow: hidden">
      <AppSidebar :collapsed="collapsed" />
      <div style="flex: 1; background: #f0f2f5; padding: 20px; overflow: auto">
        <router-view />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import AppHeader from './AppHeader.vue'
import AppSidebar from './AppSidebar.vue'

const collapsed = ref(false)
</script>
