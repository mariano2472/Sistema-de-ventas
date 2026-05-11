-- ============================================================
--  TechStore – Sistema de Ventas
--  TP3 Programación III – Script de Base de Datos (SQLite)
-- ============================================================

-- ──────────────────────────────────────────────
-- 1. TABLAS
-- ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS categorias (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre    TEXT    NOT NULL UNIQUE,
    descripcion TEXT
);

CREATE TABLE IF NOT EXISTS productos (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre       TEXT    NOT NULL,
    descripcion  TEXT,
    precio       REAL    NOT NULL CHECK(precio >= 0),
    stock        INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
    id_categoria INTEGER NOT NULL,
    fecha_alta   TEXT    DEFAULT (datetime('now')),
    FOREIGN KEY (id_categoria) REFERENCES categorias(id)
);

CREATE TABLE IF NOT EXISTS clientes (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre         TEXT NOT NULL,
    email          TEXT NOT NULL UNIQUE,
    telefono       TEXT,
    fecha_registro TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS usuarios (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre        TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    rol           TEXT NOT NULL DEFAULT 'vendedor',  -- admin | vendedor
    fecha_registro TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ventas (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    id_cliente   INTEGER NOT NULL,
    id_usuario   INTEGER NOT NULL,
    fecha_venta  TEXT    DEFAULT (datetime('now')),
    total        REAL    NOT NULL DEFAULT 0,
    estado       TEXT    NOT NULL DEFAULT 'completada',  -- completada | anulada
    FOREIGN KEY (id_cliente) REFERENCES clientes(id),
    FOREIGN KEY (id_usuario) REFERENCES usuarios(id)
);

CREATE TABLE IF NOT EXISTS detalle_ventas (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    id_venta    INTEGER NOT NULL,
    id_producto INTEGER NOT NULL,
    cantidad    INTEGER NOT NULL CHECK(cantidad > 0),
    precio_unit REAL    NOT NULL CHECK(precio_unit >= 0),
    subtotal    REAL    GENERATED ALWAYS AS (cantidad * precio_unit) STORED,
    FOREIGN KEY (id_venta)    REFERENCES ventas(id),
    FOREIGN KEY (id_producto) REFERENCES productos(id)
);

-- ──────────────────────────────────────────────
-- 2. TRIGGER
--    Cuando se inserta un detalle de venta,
--    el trigger descuenta automáticamente el
--    stock del producto correspondiente.
--    Si no hay stock suficiente, lanza un error
--    que provoca el ROLLBACK de la transacción.
-- ──────────────────────────────────────────────

CREATE TRIGGER IF NOT EXISTS trg_descontar_stock
AFTER INSERT ON detalle_ventas
BEGIN
    -- Verifica stock disponible
    SELECT CASE
        WHEN (SELECT stock FROM productos WHERE id = NEW.id_producto) < NEW.cantidad
        THEN RAISE(ABORT, 'Stock insuficiente para el producto solicitado')
    END;

    -- Descuenta el stock
    UPDATE productos
    SET stock = stock - NEW.cantidad
    WHERE id = NEW.id_producto;
END;

-- ──────────────────────────────────────────────
-- 3. DATOS DE EJEMPLO
-- ──────────────────────────────────────────────

INSERT OR IGNORE INTO categorias (nombre, descripcion) VALUES
    ('Smartphones',  'Teléfonos inteligentes y accesorios'),
    ('Laptops',      'Computadoras portátiles'),
    ('Audio',        'Auriculares, parlantes y equipos de sonido'),
    ('Periféricos',  'Teclados, mouses y accesorios de PC'),
    ('Tablets',      'Tablets y e-readers');

INSERT OR IGNORE INTO productos (nombre, descripcion, precio, stock, id_categoria) VALUES
    ('iPhone 15 Pro',         '128 GB, Titanio Natural',         1299.99, 15, 1),
    ('Samsung Galaxy S24',    '256 GB, Phantom Black',           999.99,  20, 1),
    ('Xiaomi Redmi Note 13',  '128 GB, Midnight Black',          299.99,  30, 1),
    ('MacBook Air M3',        '13", 8 GB RAM, 256 GB SSD',       1099.99, 8,  2),
    ('Lenovo IdeaPad 5',      '15.6", Ryzen 5, 512 GB SSD',     649.99,  12, 2),
    ('Dell XPS 15',           '15.6", Core i7, 1 TB SSD',       1499.99, 5,  2),
    ('Sony WH-1000XM5',       'Auriculares Noise Cancelling',    349.99,  25, 3),
    ('JBL Charge 5',          'Parlante Bluetooth portátil',     149.99,  40, 3),
    ('AirPods Pro 2da Gen',   'Con chip H2 y ANC',              249.99,  18, 3),
    ('Logitech MX Keys',      'Teclado inalámbrico retroiluminado', 109.99, 22, 4),
    ('Razer DeathAdder V3',   'Mouse gamer ergonómico',          69.99,  35, 4),
    ('iPad Air 5ta Gen',      '10.9", M1, 64 GB, WiFi',         599.99,  10, 5);

INSERT OR IGNORE INTO clientes (nombre, email, telefono) VALUES
    ('Valentina Ruiz',   'vruiz@gmail.com',      '3814001001'),
    ('Mateo González',   'mgonzalez@outlook.com','3814002002'),
    ('Sofía Herrera',    'sherrera@yahoo.com',   '3814003003'),
    ('Nicolás Pérez',    'nperez@gmail.com',     '3814004004'),
    ('Lucía Fernández',  'lfernandez@gmail.com', '3814005005');

-- Nota: el usuario admin se crea al iniciar el servidor (initDb)
-- password: Admin1234! (hasheada con bcrypt)
