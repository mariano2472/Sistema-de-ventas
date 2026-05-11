const initSqlJs = require('sql.js');
const path      = require('path');
const fs        = require('fs');
const bcrypt    = require('bcryptjs');

const DB_PATH = path.join(__dirname, '..', 'techstore.db');

let db;

// ── Persiste la BD en disco ───────────────────────────────────
function persist() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// ── Helpers que imitan la API de better-sqlite3 ───────────────
function run(sql, params = []) {
  db.run(sql, params);
  persist();
}

function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const found = stmt.step();
  const row   = found ? stmt.getAsObject() : undefined;
  stmt.free();
  return row;
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function lastInsertRowid() {
  return get('SELECT last_insert_rowid() AS id').id;
}

// ── Transacción manual con ROLLBACK ──────────────────────────
function transaction(fn) {
  return function (...args) {
    db.run('BEGIN');
    try {
      const result = fn(...args);
      db.run('COMMIT');
      persist();
      return result;
    } catch (err) {
      try { db.run('ROLLBACK'); } catch (_) {}
      throw err;
    }
  };
}

function getDb() {
  return { run, get, all, lastInsertRowid, transaction };
}

// ── Inicialización (async porque sql.js usa WASM) ─────────────
async function initDb() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON');

  // ── Tablas ──────────────────────────────────────────────────
  db.run(`CREATE TABLE IF NOT EXISTS categorias (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL UNIQUE, descripcion TEXT)`);

  db.run(`CREATE TABLE IF NOT EXISTS productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, descripcion TEXT,
    precio REAL NOT NULL CHECK(precio>=0), stock INTEGER NOT NULL DEFAULT 0 CHECK(stock>=0),
    id_categoria INTEGER NOT NULL, fecha_alta TEXT DEFAULT (datetime('now')),
    FOREIGN KEY(id_categoria) REFERENCES categorias(id))`);

  db.run(`CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE, telefono TEXT,
    fecha_registro TEXT DEFAULT (datetime('now')))`);

  db.run(`CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
    rol TEXT NOT NULL DEFAULT 'vendedor', fecha_registro TEXT DEFAULT (datetime('now')))`);

  db.run(`CREATE TABLE IF NOT EXISTS ventas (
    id INTEGER PRIMARY KEY AUTOINCREMENT, id_cliente INTEGER NOT NULL,
    id_usuario INTEGER NOT NULL, fecha_venta TEXT DEFAULT (datetime('now')),
    total REAL NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'completada',
    FOREIGN KEY(id_cliente) REFERENCES clientes(id),
    FOREIGN KEY(id_usuario) REFERENCES usuarios(id))`);

  db.run(`CREATE TABLE IF NOT EXISTS detalle_ventas (
    id INTEGER PRIMARY KEY AUTOINCREMENT, id_venta INTEGER NOT NULL,
    id_producto INTEGER NOT NULL, cantidad INTEGER NOT NULL CHECK(cantidad>0),
    precio_unit REAL NOT NULL CHECK(precio_unit>=0),
    subtotal REAL GENERATED ALWAYS AS (cantidad*precio_unit) STORED,
    FOREIGN KEY(id_venta) REFERENCES ventas(id),
    FOREIGN KEY(id_producto) REFERENCES productos(id))`);

  // ── Trigger ──────────────────────────────────────────────────
  db.run(`CREATE TRIGGER IF NOT EXISTS trg_descontar_stock
    AFTER INSERT ON detalle_ventas
    BEGIN
      SELECT CASE
        WHEN (SELECT stock FROM productos WHERE id=NEW.id_producto) < NEW.cantidad
        THEN RAISE(ABORT,'Stock insuficiente para el producto solicitado')
      END;
      UPDATE productos SET stock=stock-NEW.cantidad WHERE id=NEW.id_producto;
    END`);

  // ── Datos de ejemplo ─────────────────────────────────────────
  const catCount = get('SELECT COUNT(*) AS c FROM categorias').c;
  if (catCount === 0) {
    [['Smartphones','Teléfonos inteligentes'],['Laptops','Computadoras portátiles'],
     ['Audio','Auriculares y parlantes'],['Periféricos','Teclados y mouses'],
     ['Tablets','Tablets y e-readers']
    ].forEach(([n,d]) => db.run('INSERT INTO categorias(nombre,descripcion)VALUES(?,?)',[n,d]));

    [['iPhone 15 Pro','128GB Titanio Natural',1299.99,15,1],
     ['Samsung Galaxy S24','256GB Phantom Black',999.99,20,1],
     ['Xiaomi Redmi Note 13','128GB Midnight Black',299.99,30,1],
     ['MacBook Air M3','13" 8GB 256GB SSD',1099.99,8,2],
     ['Lenovo IdeaPad 5','15.6" Ryzen 5 512GB',649.99,12,2],
     ['Dell XPS 15','15.6" Core i7 1TB',1499.99,5,2],
     ['Sony WH-1000XM5','Noise Cancelling',349.99,25,3],
     ['JBL Charge 5','Parlante Bluetooth',149.99,40,3],
     ['AirPods Pro 2da Gen','Chip H2 y ANC',249.99,18,3],
     ['Logitech MX Keys','Teclado inalámbrico retroiluminado',109.99,22,4],
     ['Razer DeathAdder V3','Mouse gamer ergonómico',69.99,35,4],
     ['iPad Air 5ta Gen','10.9" M1 64GB WiFi',599.99,10,5],
    ].forEach(([n,d,p,s,c]) =>
      db.run('INSERT INTO productos(nombre,descripcion,precio,stock,id_categoria)VALUES(?,?,?,?,?)',[n,d,p,s,c]));

    [['Valentina Ruiz','vruiz@gmail.com','3814001001'],
     ['Mateo González','mgonzalez@outlook.com','3814002002'],
     ['Sofía Herrera','sherrera@yahoo.com','3814003003'],
     ['Nicolás Pérez','nperez@gmail.com','3814004004'],
     ['Lucía Fernández','lfernandez@gmail.com','3814005005'],
    ].forEach(([n,e,t]) =>
      db.run('INSERT INTO clientes(nombre,email,telefono)VALUES(?,?,?)',[n,e,t]));

    persist();
  }

  // ── Admin ────────────────────────────────────────────────────
  if (!get("SELECT id FROM usuarios WHERE email='admin@techstore.com'")) {
    const hash = bcrypt.hashSync('Admin1234!', 10);
    db.run("INSERT INTO usuarios(nombre,email,password_hash,rol)VALUES('Administrador','admin@techstore.com',?,'admin')",[hash]);
    persist();
    console.log('✅ Admin: admin@techstore.com / Admin1234!');
  }

  console.log('✅ Base de datos lista');
}

module.exports = { getDb, initDb };
