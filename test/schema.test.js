const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');

const { runMigrations, SCHEMA_VERSION } = require('../main/database/schema');

function loadSalesHandlersWithDb(db) {
  const connectionPath = require.resolve('../main/database/connection');
  const orderNoPath = require.resolve('../main/utils/orderNo');
  const sharedPath = require.resolve('../main/ipc/_shared');
  const salesPath = require.resolve('../main/ipc/sales');

  const connection = require(connectionPath);
  const originalGetDb = connection.getDb;

  connection.getDb = () => db;
  delete require.cache[orderNoPath];
  delete require.cache[sharedPath];
  delete require.cache[salesPath];

  const handlers = require(salesPath);

  return {
    handlers,
    restore() {
      connection.getDb = originalGetDb;
      delete require.cache[orderNoPath];
      delete require.cache[sharedPath];
      delete require.cache[salesPath];
    }
  };
}

test('runMigrations creates schema and seeds order sequences', () => {
  const db = new Database(':memory:');

  runMigrations(db);

  const versionRow = db
    .prepare('SELECT version FROM schema_version ORDER BY version DESC LIMIT 1')
    .get();
  assert.equal(versionRow.version, SCHEMA_VERSION);

  const seqRows = db
    .prepare('SELECT prefix, current_no FROM order_sequences ORDER BY prefix')
    .all();
  assert.deepEqual(seqRows, [
    { prefix: 'PO', current_no: 0 },
    { prefix: 'PR', current_no: 0 },
    { prefix: 'SO', current_no: 0 },
    { prefix: 'SR', current_no: 0 },
    { prefix: 'WO', current_no: 0 }
  ]);

  const productInventoryColumns = db.prepare('PRAGMA table_info(product_inventory)').all();
  assert.ok(productInventoryColumns.some((column) => column.name === 'locked_qty'));

  const workOrderColumns = db.prepare('PRAGMA table_info(work_orders)').all();
  assert.ok(workOrderColumns.some((column) => column.name === 'related_sales_order_id'));

  const salesOrderColumns = db.prepare('PRAGMA table_info(sales_orders)').all();
  assert.ok(salesOrderColumns.some((column) => column.name === 'auto_work_order_id'));

  const reservationColumns = db.prepare('PRAGMA table_info(sales_order_reservations)').all();
  assert.ok(reservationColumns.some((column) => column.name === 'order_item_id'));
});

test('runMigrations upgrades existing products table with safety_stock and lock columns', () => {
  const db = new Database(':memory:');

  db.exec(`
    CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      spec TEXT DEFAULT '',
      category TEXT DEFAULT '',
      unit TEXT NOT NULL,
      price REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT '启用',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      remark TEXT DEFAULT ''
    );
    CREATE TABLE product_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL UNIQUE,
      current_qty REAL NOT NULL DEFAULT 0,
      safety_stock REAL DEFAULT 0,
      last_updated TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE sales_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      customer_name TEXT NOT NULL,
      order_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '待备货'
    );
    CREATE TABLE work_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT NOT NULL UNIQUE,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT '待领料'
    );
    CREATE TABLE inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER NOT NULL UNIQUE,
      current_qty REAL NOT NULL DEFAULT 0,
      safety_stock REAL DEFAULT 0,
      max_stock REAL DEFAULT 0,
      last_updated TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      safety_stock REAL DEFAULT 0
    );
    CREATE TABLE schema_version (version INTEGER PRIMARY KEY);
    CREATE TABLE order_sequences (
      prefix TEXT PRIMARY KEY,
      current_no INTEGER NOT NULL DEFAULT 0
    );
  `);
  db.prepare(
    "INSERT INTO products (id, code, name, unit, price, status, remark) VALUES (1, 'P000001', '测试产品', '件', 10, '启用', '')"
  ).run();
  db.prepare('INSERT INTO product_inventory (product_id, current_qty, safety_stock) VALUES (1, 5, 12)').run();
  db.prepare('INSERT INTO schema_version (version) VALUES (2)').run();

  runMigrations(db);

  const productColumns = db.prepare('PRAGMA table_info(products)').all();
  assert.ok(productColumns.some((column) => column.name === 'safety_stock'));

  const inventoryColumns = db.prepare('PRAGMA table_info(product_inventory)').all();
  assert.ok(inventoryColumns.some((column) => column.name === 'locked_qty'));

  const product = db.prepare('SELECT safety_stock FROM products WHERE id = 1').get();
  assert.equal(product.safety_stock, 12);
});

test('sales:create reserves available stock and creates linked work order for shortage items', () => {
  const db = new Database(':memory:');
  runMigrations(db);

  db.prepare(
    "INSERT INTO customers (id, code, name, status) VALUES (1, 'C000001', '客户A', '启用')"
  ).run();
  db.prepare(
    "INSERT INTO products (id, code, name, spec, unit, price, safety_stock, status) VALUES (1, 'P000001', '现货产品', 'A', '件', 100, 2, '启用')"
  ).run();
  db.prepare(
    "INSERT INTO products (id, code, name, spec, unit, price, safety_stock, status) VALUES (2, 'P000002', '缺货产品', 'B', '件', 80, 1, '启用')"
  ).run();
  db.prepare('INSERT INTO product_inventory (product_id, current_qty, safety_stock, locked_qty) VALUES (1, 5, 2, 0)').run();
  db.prepare('INSERT INTO product_inventory (product_id, current_qty, safety_stock, locked_qty) VALUES (2, 0, 1, 0)').run();
  db.prepare(
    "INSERT INTO materials (id, code, name, spec, unit, safety_stock, status) VALUES (1, 'M000001', '钢材', 'X', 'kg', 0, '启用')"
  ).run();
  db.prepare('INSERT INTO inventory (material_id, current_qty, safety_stock) VALUES (1, 10, 0)').run();
  db.prepare(
    "INSERT INTO bom (id, product_id, version, status, remark) VALUES (1, 2, 1, '启用', '')"
  ).run();
  db.prepare(
    'INSERT INTO bom_items (bom_id, material_id, quantity, remark) VALUES (1, 1, 2, \'\')'
  ).run();

  const loader = loadSalesHandlersWithDb(db);

  try {
    const result = loader.handlers['sales:create']({
      customer_id: 1,
      order_date: '2026-05-18',
      items: [
        { product_id: 1, quantity: 3, price: 100 },
        { product_id: 2, quantity: 4, price: 80 }
      ]
    });

    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(result.id);
    assert.equal(order.status, '待生产');
    assert.ok(order.auto_work_order_id > 0);

    const reservation = db
      .prepare('SELECT quantity FROM sales_order_reservations WHERE order_id = ? ORDER BY id LIMIT 1')
      .get(result.id);
    assert.equal(reservation.quantity, 3);

    const productInventory1 = db
      .prepare('SELECT current_qty, locked_qty FROM product_inventory WHERE product_id = 1')
      .get();
    assert.deepEqual(productInventory1, { current_qty: 5, locked_qty: 3 });

    const workOrder = db
      .prepare('SELECT product_id, quantity, related_sales_order_id FROM work_orders WHERE related_sales_order_id = ?')
      .get(result.id);
    assert.deepEqual(workOrder, {
      product_id: 2,
      quantity: 4,
      related_sales_order_id: result.id
    });

    const workOrderMaterial = db
      .prepare('SELECT material_id, required_qty FROM work_order_materials WHERE order_id = ?')
      .get(order.auto_work_order_id);
    assert.deepEqual(workOrderMaterial, { material_id: 1, required_qty: 8 });
  } finally {
    loader.restore();
  }
});
