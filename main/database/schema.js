const SCHEMA_VERSION = 5

const migrations = [
  // v1: 初始建表
  `
  -- 原材料
  CREATE TABLE IF NOT EXISTS materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    spec TEXT DEFAULT '',
    category TEXT DEFAULT '',
    unit TEXT NOT NULL,
    price REAL DEFAULT 0,
    safety_stock REAL DEFAULT 0,
    supplier_id INTEGER,
    status TEXT NOT NULL DEFAULT '启用',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
  );
  CREATE INDEX IF NOT EXISTS idx_materials_code ON materials(code);
  CREATE INDEX IF NOT EXISTS idx_materials_status ON materials(status);

  -- 产品
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    spec TEXT DEFAULT '',
    category TEXT DEFAULT '',
    unit TEXT NOT NULL,
    price REAL DEFAULT 0,
    safety_stock REAL DEFAULT 0,
    status TEXT NOT NULL DEFAULT '启用',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_products_code ON products(code);
  CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);

  -- 供应商
  CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    contact_person TEXT DEFAULT '',
    contact_phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT '启用',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_suppliers_code ON suppliers(code);

  -- 客户
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    contact_person TEXT DEFAULT '',
    contact_phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT '启用',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_customers_code ON customers(code);

  -- BOM
  CREATE TABLE IF NOT EXISTS bom (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT '启用',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (product_id) REFERENCES products(id),
    UNIQUE(product_id, version)
  );
  CREATE INDEX IF NOT EXISTS idx_bom_product ON bom(product_id);

  CREATE TABLE IF NOT EXISTS bom_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bom_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    remark TEXT DEFAULT '',
    FOREIGN KEY (bom_id) REFERENCES bom(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES materials(id)
  );
  CREATE INDEX IF NOT EXISTS idx_bom_items_bom ON bom_items(bom_id);

  -- 采购单
  CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    supplier_id INTEGER NOT NULL,
    supplier_name TEXT NOT NULL,
    order_date TEXT NOT NULL,
    expected_date TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT '待到货',
    total_amount REAL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
  );
  CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);

  CREATE TABLE IF NOT EXISTS purchase_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    material_name TEXT NOT NULL,
    spec TEXT DEFAULT '',
    unit TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    price REAL DEFAULT 0,
    amount REAL DEFAULT 0,
    received_qty REAL DEFAULT 0,
    FOREIGN KEY (order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES materials(id)
  );
  CREATE INDEX IF NOT EXISTS idx_purchase_order_items_order ON purchase_order_items(order_id);

  CREATE TABLE IF NOT EXISTS purchase_receiving (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    order_item_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    quantity REAL NOT NULL,
    receive_date TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (order_id) REFERENCES purchase_orders(id),
    FOREIGN KEY (order_item_id) REFERENCES purchase_order_items(id),
    FOREIGN KEY (material_id) REFERENCES materials(id)
  );

  -- 生产工单
  CREATE TABLE IF NOT EXISTS work_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    bom_id INTEGER,
    status TEXT NOT NULL DEFAULT '待领料',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    completed_at TEXT DEFAULT '',
    remark TEXT DEFAULT '',
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (bom_id) REFERENCES bom(id)
  );
  CREATE INDEX IF NOT EXISTS idx_work_orders_status ON work_orders(status);

  CREATE TABLE IF NOT EXISTS work_order_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    material_name TEXT NOT NULL,
    required_qty REAL DEFAULT 0,
    actual_qty REAL DEFAULT 0,
    unit TEXT NOT NULL,
    FOREIGN KEY (order_id) REFERENCES work_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES materials(id)
  );

  CREATE TABLE IF NOT EXISTS material_picking (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    quantity REAL NOT NULL,
    pick_date TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (order_id) REFERENCES work_orders(id),
    FOREIGN KEY (material_id) REFERENCES materials(id)
  );

  -- 销售单
  CREATE TABLE IF NOT EXISTS sales_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    customer_id INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    order_date TEXT NOT NULL,
    delivery_date TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT '待备货',
    total_amount REAL DEFAULT 0,
    destination TEXT DEFAULT '',
    contact_person TEXT DEFAULT '',
    contact_phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );
  CREATE INDEX IF NOT EXISTS idx_sales_orders_status ON sales_orders(status);

  CREATE TABLE IF NOT EXISTS sales_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    spec TEXT DEFAULT '',
    unit TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    price REAL DEFAULT 0,
    amount REAL DEFAULT 0,
    shipped_qty REAL DEFAULT 0,
    FOREIGN KEY (order_id) REFERENCES sales_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS shipping_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    order_item_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity REAL NOT NULL,
    ship_date TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (order_id) REFERENCES sales_orders(id),
    FOREIGN KEY (order_item_id) REFERENCES sales_order_items(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  -- 退货单
  CREATE TABLE IF NOT EXISTS return_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    original_order_id INTEGER NOT NULL,
    original_order_no TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT '待处理',
    reason TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS return_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    return_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    material_name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    unit TEXT NOT NULL,
    FOREIGN KEY (return_id) REFERENCES return_orders(id) ON DELETE CASCADE
  );

  -- 库存
  CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    material_id INTEGER NOT NULL UNIQUE,
    current_qty REAL NOT NULL DEFAULT 0,
    locked_qty REAL NOT NULL DEFAULT 0,
    safety_stock REAL DEFAULT 0,
    max_stock REAL DEFAULT 0,
    last_updated TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (material_id) REFERENCES materials(id)
  );

  CREATE TABLE IF NOT EXISTS inventory_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    material_id INTEGER NOT NULL,
    material_name TEXT NOT NULL,
    change_type TEXT NOT NULL,
    quantity REAL NOT NULL,
    before_qty REAL NOT NULL,
    after_qty REAL NOT NULL,
    related_order_no TEXT DEFAULT '',
    related_order_type TEXT DEFAULT '',
    operator TEXT DEFAULT '',
    operate_time TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (material_id) REFERENCES materials(id)
  );
  CREATE INDEX IF NOT EXISTS idx_inventory_records_material ON inventory_records(material_id);
  CREATE INDEX IF NOT EXISTS idx_inventory_records_time ON inventory_records(operate_time);

  -- 单号序列
  CREATE TABLE IF NOT EXISTS order_sequences (
    prefix TEXT PRIMARY KEY,
    current_no INTEGER NOT NULL DEFAULT 0
  );

  -- 悲观锁
  CREATE TABLE IF NOT EXISTS locks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    resource_type TEXT NOT NULL,
    resource_id INTEGER NOT NULL,
    locked_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    expires_at TEXT NOT NULL,
    UNIQUE(resource_type, resource_id)
  );

  -- 审计日志
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    record_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    field_name TEXT DEFAULT '',
    old_value TEXT DEFAULT '',
    new_value TEXT DEFAULT '',
    changed_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX IF NOT EXISTS idx_audit_log_table ON audit_log(table_name, record_id);

  -- 版本跟踪
  CREATE TABLE IF NOT EXISTS schema_version (
    version INTEGER PRIMARY KEY
  );
  `,
  // v2: 产品库存管理 + 销售生产联动
  `
  -- 产品库存表
  CREATE TABLE IF NOT EXISTS product_inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL UNIQUE,
    current_qty REAL NOT NULL DEFAULT 0,
    locked_qty REAL NOT NULL DEFAULT 0,
    safety_stock REAL DEFAULT 0,
    last_updated TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  -- 产品库存记录表
  CREATE TABLE IF NOT EXISTS product_inventory_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    change_type TEXT NOT NULL,
    quantity REAL NOT NULL,
    before_qty REAL NOT NULL,
    after_qty REAL NOT NULL,
    related_order_no TEXT DEFAULT '',
    related_order_type TEXT DEFAULT '',
    operator TEXT DEFAULT '',
    operate_time TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    remark TEXT DEFAULT '',
    FOREIGN KEY (product_id) REFERENCES products(id)
  );
  CREATE INDEX IF NOT EXISTS idx_pir_product ON product_inventory_records(product_id);
  CREATE INDEX IF NOT EXISTS idx_pir_time ON product_inventory_records(operate_time);
  `,
  // v3: 产品主数据补充安全库存字段
  (db) => {
    const columns = db.prepare('PRAGMA table_info(products)').all();
    const hasSafetyStock = columns.some((column) => column.name === 'safety_stock');
    if (!hasSafetyStock) {
      db.exec('ALTER TABLE products ADD COLUMN safety_stock REAL DEFAULT 0;');
    }
    db.exec(`
      UPDATE products
      SET safety_stock = COALESCE((
        SELECT pi.safety_stock
        FROM product_inventory pi
        WHERE pi.product_id = products.id
      ), 0);
    `);
  },
  (db) => {
    const addColumnIfMissing = (tableName, columnName, definition) => {
      const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
      if (!columns.some((column) => column.name === columnName)) {
        db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition};`);
      }
    };

    addColumnIfMissing('sales_orders', 'auto_work_order_id', 'INTEGER');
    addColumnIfMissing('work_orders', 'related_sales_order_id', 'INTEGER');
    addColumnIfMissing('product_inventory', 'locked_qty', 'REAL NOT NULL DEFAULT 0');

    db.exec(`
      UPDATE inventory
      SET safety_stock = COALESCE((
        SELECT m.safety_stock
        FROM materials m
        WHERE m.id = inventory.material_id
      ), safety_stock, 0);

      UPDATE product_inventory
      SET safety_stock = COALESCE((
        SELECT p.safety_stock
        FROM products p
        WHERE p.id = product_inventory.product_id
      ), safety_stock, 0),
          locked_qty = COALESCE(locked_qty, 0);

      INSERT OR IGNORE INTO product_inventory (product_id, current_qty, locked_qty, safety_stock)
      SELECT p.id, 0, 0, COALESCE(p.safety_stock, 0)
      FROM products p;

      CREATE INDEX IF NOT EXISTS idx_work_orders_related_sales_order
      ON work_orders(related_sales_order_id);

      CREATE INDEX IF NOT EXISTS idx_sales_orders_auto_work_order
      ON sales_orders(auto_work_order_id);
    `);
  },
  (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS sales_order_reservations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        order_item_id INTEGER NOT NULL UNIQUE,
        product_id INTEGER NOT NULL,
        quantity REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
        FOREIGN KEY (order_id) REFERENCES sales_orders(id) ON DELETE CASCADE,
        FOREIGN KEY (order_item_id) REFERENCES sales_order_items(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id)
      );

      CREATE INDEX IF NOT EXISTS idx_sales_order_reservations_order
      ON sales_order_reservations(order_id);

      CREATE INDEX IF NOT EXISTS idx_sales_order_reservations_product
      ON sales_order_reservations(product_id);
    `);
  }
]

function runMigrations(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)')
  const row = db.prepare('SELECT version FROM schema_version ORDER BY version DESC LIMIT 1').get()
  const currentVersion = row ? row.version : 0

  if (currentVersion >= SCHEMA_VERSION) return

  db.transaction(() => {
    for (let i = currentVersion; i < SCHEMA_VERSION; i++) {
      const migration = migrations[i]
      if (typeof migration === 'function') {
        migration(db)
      } else {
        db.exec(migration)
      }
    }
    db.prepare('INSERT OR REPLACE INTO schema_version (version) VALUES (?)').run(SCHEMA_VERSION)
  })()

  // 初始化单号序列（如果不存在）
  const seqCount = db.prepare('SELECT COUNT(*) as cnt FROM order_sequences').get()
  if (seqCount.cnt === 0) {
    db.exec(`
      INSERT INTO order_sequences (prefix, current_no) VALUES
        ('PO', 0), ('WO', 0), ('SO', 0), ('PR', 0), ('SR', 0)
    `)
  }
}

module.exports = { runMigrations, SCHEMA_VERSION }
