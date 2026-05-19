const ExcelJS = require('exceljs')
const { getDb } = require('../database/connection')

const handlers = {
  'excel:exportData': async (data) => {
    const { type, params } = data
    const db = getDb()
    const workbook = new ExcelJS.Workbook()

    let rows = []
    let columns = []
    let fileName = ''

    switch (type) {
      case 'inventory': {
        fileName = '库存清单.xlsx'
        const sheet = workbook.addWorksheet('库存清单')
        columns = [
          { header: '物料编码', key: 'material_code', width: 15 },
          { header: '物料名称', key: 'material_name', width: 20 },
          { header: '规格型号', key: 'spec', width: 15 },
          { header: '单位', key: 'unit', width: 8 },
          { header: '当前库存', key: 'current_qty', width: 12 },
          { header: '安全库存', key: 'safety_stock', width: 12 },
          { header: '库存价值', key: 'value', width: 15 }
        ]
        rows = db.prepare(`
          SELECT m.code as material_code, m.name as material_name, m.spec, m.unit,
                 i.current_qty, i.safety_stock, (i.current_qty * m.price) as value
          FROM inventory i LEFT JOIN materials m ON i.material_id = m.id
          ORDER BY m.code
        `).all()
        sheet.columns = columns
        sheet.addRows(rows)
        break
      }
      case 'inventory_records': {
        fileName = '出入库记录.xlsx'
        const sheet = workbook.addWorksheet('出入库记录')
        columns = [
          { header: '物料名称', key: 'material_name', width: 20 },
          { header: '变动类型', key: 'change_type', width: 10 },
          { header: '变动数量', key: 'quantity', width: 12 },
          { header: '变动前', key: 'before_qty', width: 12 },
          { header: '变动后', key: 'after_qty', width: 12 },
          { header: '关联单据', key: 'related_order_no', width: 15 },
          { header: '操作时间', key: 'operate_time', width: 20 }
        ]
        rows = db.prepare('SELECT * FROM inventory_records ORDER BY operate_time DESC').all()
        sheet.columns = columns
        sheet.addRows(rows)
        break
      }
      case 'materials': {
        fileName = '原材料列表.xlsx'
        const sheet = workbook.addWorksheet('原材料')
        columns = [
          { header: '编码', key: 'code', width: 12 },
          { header: '名称', key: 'name', width: 20 },
          { header: '规格', key: 'spec', width: 15 },
          { header: '类别', key: 'category', width: 12 },
          { header: '单位', key: 'unit', width: 8 },
          { header: '参考单价', key: 'price', width: 12 },
          { header: '安全库存', key: 'safety_stock', width: 12 },
          { header: '状态', key: 'status', width: 8 }
        ]
        rows = db.prepare('SELECT * FROM materials ORDER BY code').all()
        sheet.columns = columns
        sheet.addRows(rows)
        break
      }
      default:
        throw new Error('不支持的导出类型')
    }

    const buffer = await workbook.xlsx.writeBuffer()
    return {
      fileName,
      data: buffer.toString('base64')
    }
  },

  'excel:importTemplate': async (data) => {
    const { type } = data
    const workbook = new ExcelJS.Workbook()
    let columns = []
    let sheetName = ''
    let fileName = ''

    switch (type) {
      case 'materials':
        sheetName = '原材料';
        fileName = '原材料导入模板.xlsx';
        columns = ['名称*', '规格型号', '类别', '单位*', '参考单价', '安全库存', '备注'];
        break
      case 'products':
        sheetName = '产品';
        fileName = '产品导入模板.xlsx';
        columns = ['名称*', '规格型号', '类别', '单位*', '参考售价', '备注'];
        break
      case 'suppliers':
        sheetName = '供应商';
        fileName = '供应商导入模板.xlsx';
        columns = ['名称*', '联系人', '联系电话', '地址', '备注'];
        break
      case 'customers':
        sheetName = '客户';
        fileName = '客户导入模板.xlsx';
        columns = ['名称*', '联系人', '联系电话', '地址', '备注'];
        break
      default:
        throw new Error('不支持的导入类型')
    }

    const sheet = workbook.addWorksheet(sheetName)
    sheet.addRow(columns)

    const buffer = await workbook.xlsx.writeBuffer()
    return {
      fileName,
      data: buffer.toString('base64')
    }
  },

  'excel:importData': async (data) => {
    const { type, fileData } = data
    if (!fileData) throw new Error('请提供文件数据')

    const buffer = Buffer.from(fileData, 'base64')
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer)
    const sheet = workbook.worksheets[0]
    if (!sheet || sheet.rowCount < 2) throw new Error('Excel文件为空或格式不正确')

    const rows = []
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return // 跳过表头
      const values = row.values.slice(1) // 跳过第一列（rowNumber）
      rows.push(values)
    })

    // 根据类型映射列
    let mappedRows = []
    switch (type) {
      case 'materials':
        mappedRows = rows.map(r => ({
          name: r[0] || '',
          spec: r[1] || '',
          category: r[2] || '',
          unit: r[3] || '',
          price: parseFloat(r[4]) || 0,
          safety_stock: parseFloat(r[5]) || 0,
          remark: r[6] || ''
        }))
        break
      case 'products':
        mappedRows = rows.map(r => ({
          name: r[0] || '',
          spec: r[1] || '',
          category: r[2] || '',
          unit: r[3] || '',
          price: parseFloat(r[4]) || 0,
          remark: r[5] || ''
        }))
        break
      case 'suppliers':
        mappedRows = rows.map(r => ({
          name: r[0] || '',
          contact_person: r[1] || '',
          contact_phone: r[2] || '',
          address: r[3] || '',
          remark: r[4] || ''
        }))
        break
      case 'customers':
        mappedRows = rows.map(r => ({
          name: r[0] || '',
          contact_person: r[1] || '',
          contact_phone: r[2] || '',
          address: r[3] || '',
          remark: r[4] || ''
        }))
        break
    }

    // 调用对应的 import handler
    const ipcHandlers = require('./index').ipcHandlers
    const handler = ipcHandlers[`${type}:importData`]
    if (handler) {
      return await handler(mappedRows)
    }
    throw new Error('不支持的导入类型')
  }
}

module.exports = handlers
