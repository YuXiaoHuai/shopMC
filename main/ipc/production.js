const { getDb } = require('../database/connection');
const { generateOrderNo } = require('../utils/orderNo');
const {
  ensureMaterialInventory,
  normalizeNumber,
  updateMaterialInventory,
  updateProductInventory
} = require('./inventoryShared');

function getRemainingRequired(material) {
  return normalizeNumber((material.required_qty || 0) - (material.actual_qty || 0));
}

const handlers = {
  'production:list': (params = {}) => {
    const db = getDb();
    const { keyword = '', status = '', productId = '', page = 1, pageSize = 20 } = params;
    let where = 'WHERE 1=1';
    const binds = [];
    if (keyword) {
      where += ' AND (wo.order_no LIKE ? OR wo.product_name LIKE ?)';
      binds.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (status) {
      where += ' AND wo.status = ?';
      binds.push(status);
    }
    if (productId) {
      where += ' AND wo.product_id = ?';
      binds.push(productId);
    }

    const total = db.prepare(`SELECT COUNT(*) as cnt FROM work_orders wo ${where}`).get(...binds).cnt;
    const data = db.prepare(`
      SELECT
        wo.*,
        EXISTS(
          SELECT 1
          FROM work_order_materials wom
          WHERE wom.order_id = wo.id AND wom.actual_qty < wom.required_qty
        ) AS has_pending_pick
      FROM work_orders wo
      ${where}
      ORDER BY wo.id DESC
      LIMIT ? OFFSET ?
    `).all(...binds, pageSize, (page - 1) * pageSize);

    return {
      data: data.map((item) => ({
        ...item,
        has_pending_pick: Boolean(item.has_pending_pick)
      })),
      total
    };
  },

  'production:get': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(id);
    if (!order) {
      return null;
    }

    order.materials = db.prepare(`
      SELECT *,
             (required_qty - actual_qty) AS remaining_qty
      FROM work_order_materials
      WHERE order_id = ?
      ORDER BY id
    `).all(id);
    order.picking = db.prepare('SELECT * FROM material_picking WHERE order_id = ? ORDER BY pick_date DESC, id DESC').all(id);
    order.has_pending_pick = order.materials.some((item) => getRemainingRequired(item) > 0);
    return order;
  },

  'production:create': (data) => {
    const db = getDb();
    const product = db.prepare('SELECT id, name FROM products WHERE id = ?').get(data.product_id);
    if (!product) {
      throw new Error('产品不存在');
    }

    const quantity = normalizeNumber(data.quantity || 0);
    if (quantity <= 0) {
      throw new Error('生产数量必须大于0');
    }

    const bomId = data.bom_id || null;
    const orderNo = generateOrderNo('WO');

    return db.transaction(() => {
      const result = db.prepare(
        'INSERT INTO work_orders (order_no, product_id, product_name, quantity, bom_id, status, remark) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(orderNo, product.id, product.name, quantity, bomId, '待领料', data.remark || '');

      const orderId = result.lastInsertRowid;
      if (bomId) {
        const bomItems = db.prepare('SELECT * FROM bom_items WHERE bom_id = ?').all(bomId);
        const insertMaterial = db.prepare(
          'INSERT INTO work_order_materials (order_id, material_id, material_name, required_qty, actual_qty, unit) VALUES (?, ?, ?, ?, 0, ?)'
        );

        for (const item of bomItems) {
          const material = db.prepare('SELECT id, name, unit FROM materials WHERE id = ?').get(item.material_id);
          if (!material) {
            throw new Error('BOM原材料不存在');
          }

          const requiredQty = normalizeNumber((item.quantity || 0) * quantity);
          insertMaterial.run(orderId, material.id, material.name, requiredQty, material.unit || '');

          if (requiredQty > 0) {
            updateMaterialInventory(db, {
              materialId: material.id,
              materialName: material.name,
              lockedDelta: requiredQty,
              changeType: '锁定',
              orderNo,
              orderType: '生产工单',
              remark: '新建生产工单锁定原材料'
            });
          }
        }
      }

      return { id: orderId, orderNo };
    })();
  },

  'production:update': (params) => {
    const { id, remark = '' } = params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(id);
    if (!order) {
      throw new Error('工单不存在');
    }
    db.prepare('UPDATE work_orders SET remark = ? WHERE id = ?').run(remark, id);
    return true;
  },

  'production:pickMaterials': (data) => {
    const db = getDb();
    const { orderId, items = [] } = data;
    const order = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(orderId);
    if (!order) {
      throw new Error('工单不存在');
    }
    if (!['待领料', '生产中'].includes(order.status)) {
      throw new Error('当前工单状态不允许领料');
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('请选择领料明细');
    }

    const groupedByOrderMaterial = new Map();
    for (const item of items) {
      const materialId = Number(item.materialId);
      const quantity = normalizeNumber(item.quantity || 0);
      if (quantity <= 0) {
        throw new Error('领料数量必须大于0');
      }
      if (!groupedByOrderMaterial.has(materialId)) {
        groupedByOrderMaterial.set(materialId, {
          materialId,
          quantity: 0,
          remark: item.remark || ''
        });
      }
      groupedByOrderMaterial.get(materialId).quantity = normalizeNumber(
        groupedByOrderMaterial.get(materialId).quantity + quantity
      );
    }

    return db.transaction(() => {
      const materials = [];
      const groupedByInventory = new Map();

      for (const entry of groupedByOrderMaterial.values()) {
        const material = db.prepare('SELECT * FROM work_order_materials WHERE id = ? AND order_id = ?').get(entry.materialId, orderId);
        if (!material) {
          throw new Error('领料明细不存在，操作已取消');
        }

        const remainingRequired = getRemainingRequired(material);
        if (entry.quantity > remainingRequired) {
          throw new Error(`${material.material_name}领料数量不能超过BOM所需数量`);
        }

        materials.push({ material, pickQty: entry.quantity, remark: entry.remark });
        if (!groupedByInventory.has(material.material_id)) {
          groupedByInventory.set(material.material_id, {
            materialName: material.material_name,
            quantity: 0
          });
        }
        groupedByInventory.get(material.material_id).quantity = normalizeNumber(
          groupedByInventory.get(material.material_id).quantity + entry.quantity
        );
      }

      for (const [materialId, summary] of groupedByInventory.entries()) {
        const inventory = ensureMaterialInventory(db, materialId);
        if (normalizeNumber(inventory.current_qty || 0) < summary.quantity) {
          throw new Error(`${summary.materialName}原材料库存不足请按可用库存领取`);
        }
      }

      const insertPicking = db.prepare(
        'INSERT INTO material_picking (order_id, material_id, quantity, remark) VALUES (?, ?, ?, ?)'
      );

      for (const item of materials) {
        insertPicking.run(orderId, item.material.material_id, item.pickQty, item.remark || '');
        db.prepare('UPDATE work_order_materials SET actual_qty = actual_qty + ? WHERE id = ?').run(item.pickQty, item.material.id);

        updateMaterialInventory(db, {
          materialId: item.material.material_id,
          materialName: item.material.material_name,
          currentDelta: -item.pickQty,
          lockedDelta: -item.pickQty,
          changeType: '出库',
          orderNo: order.order_no,
          orderType: '生产工单',
          remark: '生产领料'
        });
      }

      db.prepare("UPDATE work_orders SET status = '生产中' WHERE id = ?").run(orderId);
      return true;
    })();
  },

  'production:complete': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(id);
    if (!order) {
      throw new Error('工单不存在');
    }
    if (['已完工', '已取消'].includes(order.status)) {
      throw new Error('当前工单状态不允许完工');
    }

    const materials = db.prepare('SELECT * FROM work_order_materials WHERE order_id = ?').all(id);
    if (materials.some((item) => getRemainingRequired(item) > 0)) {
      throw new Error('还有原材料未领完，不能完工');
    }

    return db.transaction(() => {
      updateProductInventory(db, {
        productId: order.product_id,
        productName: order.product_name,
        currentDelta: order.quantity,
        changeType: '入库',
        orderNo: order.order_no,
        orderType: '生产工单',
        remark: '生产完工入库'
      });

      db.prepare("UPDATE work_orders SET status = '已完工', completed_at = datetime('now','localtime') WHERE id = ?").run(id);
      return true;
    })();
  },

  'production:cancel': (params) => {
    const id = typeof params === 'object' ? params.id : params;
    const db = getDb();
    const order = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(id);
    if (!order) {
      throw new Error('工单不存在');
    }
    if (order.status === '已完工') {
      throw new Error('已完工工单不能取消');
    }
    if (order.status === '已取消') {
      throw new Error('工单已取消');
    }

    return db.transaction(() => {
      const materials = db.prepare('SELECT * FROM work_order_materials WHERE order_id = ?').all(id);
      for (const material of materials) {
        const remainingLocked = getRemainingRequired(material);
        if (remainingLocked > 0) {
          updateMaterialInventory(db, {
            materialId: material.material_id,
            materialName: material.material_name,
            lockedDelta: -remainingLocked,
            changeType: '解锁',
            orderNo: order.order_no,
            orderType: '生产工单取消',
            remark: '取消工单释放锁定库存'
          });
        }

        if (material.actual_qty > 0) {
          updateMaterialInventory(db, {
            materialId: material.material_id,
            materialName: material.material_name,
            currentDelta: material.actual_qty,
            changeType: '入库',
            orderNo: order.order_no,
            orderType: '生产工单取消',
            remark: '取消工单退回原材料'
          });
        }
      }

      db.prepare('UPDATE work_order_materials SET actual_qty = 0 WHERE order_id = ?').run(id);
      db.prepare("UPDATE work_orders SET status = '已取消' WHERE id = ?").run(id);
      return true;
    })();
  }
};

module.exports = handlers;
