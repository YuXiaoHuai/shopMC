const materials = require('./materials')
const products = require('./products')
const suppliers = require('./suppliers')
const customers = require('./customers')
const bom = require('./bom')
const purchase = require('./purchase')
const production = require('./production')
const sales = require('./sales')
const returns = require('./returns')
const inventory = require('./inventory')
const productInventory = require('./productInventory')
const reports = require('./reports')
const excel = require('./excel')
const migration = require('./migration')

// 收集所有 handler，供 Express API 使用
const ipcHandlers = {
  ...materials,
  ...products,
  ...suppliers,
  ...customers,
  ...bom,
  ...purchase,
  ...production,
  ...sales,
  ...returns,
  ...inventory,
  ...productInventory,
  ...reports,
  ...excel,
  ...migration
}

module.exports = { ipcHandlers }
