const { contextBridge, ipcRenderer } = require('electron')

function makeApi(namespace, methods) {
  const api = {}
  for (const method of methods) {
    api[method] = (...args) => ipcRenderer.invoke(`${namespace}:${method}`, ...args)
  }
  return api
}

contextBridge.exposeInMainWorld('electronAPI', {
  materials: makeApi('materials', ['list', 'get', 'create', 'update', 'remove', 'listAll', 'importData']),
  products: makeApi('products', ['list', 'get', 'create', 'update', 'remove', 'listAll', 'importData']),
  suppliers: makeApi('suppliers', ['list', 'get', 'create', 'update', 'remove', 'listAll', 'importData']),
  customers: makeApi('customers', ['list', 'get', 'create', 'update', 'remove', 'listAll', 'importData']),
  bom: makeApi('bom', ['list', 'get', 'create', 'update', 'remove', 'toggleStatus']),
  purchase: makeApi('purchase', ['list', 'get', 'create', 'update', 'receive', 'cancel', 'releaseLock']),
  production: makeApi('production', ['list', 'get', 'create', 'update', 'pickMaterials', 'complete', 'cancel']),
  sales: makeApi('sales', ['list', 'get', 'create', 'update', 'ship', 'complete', 'cancel']),
  returns: makeApi('returns', ['list', 'get', 'create', 'complete']),
  inventory: makeApi('inventory', ['list', 'get', 'adjust', 'records', 'alerts', 'dashboardSummary']),
  productInventory: makeApi('productInventory', ['list', 'get', 'adjust', 'records', 'alerts', 'dashboardSummary']),
  reports: makeApi('reports', ['inventory', 'materialInventory', 'productInventory', 'purchase', 'sales', 'production']),
  excel: makeApi('excel', ['exportData', 'importTemplate', 'importData']),
  migration: makeApi('migration', ['exportData', 'importData', 'getInfo']),
  dialog: {
    saveFile: (defaultName) => ipcRenderer.invoke('dialog:saveFile', defaultName),
    openFile: () => ipcRenderer.invoke('dialog:openFile'),
    saveJson: (defaultName) => ipcRenderer.invoke('dialog:saveJson', defaultName),
    openJson: () => ipcRenderer.invoke('dialog:openJson')
  }
})
