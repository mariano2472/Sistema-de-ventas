const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const { getDb } = require('../db');

// ══════════════════════════════════════════════
// AUTH
// ══════════════════════════════════════════════

const register = (req, res) => {
  const { nombre, email, password, rol } = req.body;
  if (!nombre || !email || !password)
    return res.status(400).json({ error: 'Nombre, email y password son requeridos' });

  const { get, run, lastInsertRowid } = getDb();

  if (get('SELECT id FROM usuarios WHERE email=?', [email]))
    return res.status(409).json({ error: 'El email ya está registrado' });

  const hash    = bcrypt.hashSync(password, 10);
  const rolFinal = rol === 'admin' ? 'admin' : 'vendedor';
  run('INSERT INTO usuarios(nombre,email,password_hash,rol)VALUES(?,?,?,?)', [nombre, email, hash, rolFinal]);
  res.status(201).json({ mensaje: 'Usuario registrado', id: lastInsertRowid() });
};

const login = (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email y password requeridos' });

  const { get } = getDb();
  const user = get('SELECT * FROM usuarios WHERE email=?', [email]);
  if (!user || !bcrypt.compareSync(password, user.password_hash))
    return res.status(401).json({ error: 'Credenciales inválidas' });

  const token = jwt.sign(
    { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
  res.json({ token, usuario: { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol } });
};

// ══════════════════════════════════════════════
// PRODUCTOS
// ══════════════════════════════════════════════

const getProductos = (req, res) => {
  const { all } = getDb();
  res.json(all(`SELECT p.*,c.nombre AS categoria FROM productos p
    JOIN categorias c ON p.id_categoria=c.id ORDER BY p.id DESC`));
};

const getProductoById = (req, res) => {
  const { get } = getDb();
  const p = get(`SELECT p.*,c.nombre AS categoria FROM productos p
    JOIN categorias c ON p.id_categoria=c.id WHERE p.id=?`, [req.params.id]);
  if (!p) return res.status(404).json({ error: 'Producto no encontrado' });
  res.json(p);
};

const createProducto = (req, res) => {
  const { nombre, descripcion, precio, stock, id_categoria } = req.body;
  if (!nombre || !precio || !id_categoria)
    return res.status(400).json({ error: 'Nombre, precio e id_categoria son requeridos' });
  const { run, lastInsertRowid } = getDb();
  run('INSERT INTO productos(nombre,descripcion,precio,stock,id_categoria)VALUES(?,?,?,?,?)',
    [nombre, descripcion || '', precio, stock ?? 0, id_categoria]);
  res.status(201).json({ mensaje: 'Producto creado', id: lastInsertRowid() });
};

const updateProducto = (req, res) => {
  const { nombre, descripcion, precio, stock, id_categoria } = req.body;
  const { get, run } = getDb();
  if (!get('SELECT id FROM productos WHERE id=?', [req.params.id]))
    return res.status(404).json({ error: 'Producto no encontrado' });
  run('UPDATE productos SET nombre=?,descripcion=?,precio=?,stock=?,id_categoria=? WHERE id=?',
    [nombre, descripcion, precio, stock, id_categoria, req.params.id]);
  res.json({ mensaje: 'Producto actualizado' });
};

const deleteProducto = (req, res) => {
  const { get, run } = getDb();
  if (!get('SELECT id FROM productos WHERE id=?', [req.params.id]))
    return res.status(404).json({ error: 'Producto no encontrado' });
  run('DELETE FROM productos WHERE id=?', [req.params.id]);
  res.json({ mensaje: 'Producto eliminado' });
};

// ══════════════════════════════════════════════
// CLIENTES
// ══════════════════════════════════════════════

const getClientes = (req, res) => {
  const { all } = getDb();
  res.json(all('SELECT * FROM clientes ORDER BY id DESC'));
};

const getClienteById = (req, res) => {
  const { get } = getDb();
  const c = get('SELECT * FROM clientes WHERE id=?', [req.params.id]);
  if (!c) return res.status(404).json({ error: 'Cliente no encontrado' });
  res.json(c);
};

const createCliente = (req, res) => {
  const { nombre, email, telefono } = req.body;
  if (!nombre || !email) return res.status(400).json({ error: 'Nombre y email requeridos' });
  const { get, run, lastInsertRowid } = getDb();
  if (get('SELECT id FROM clientes WHERE email=?', [email]))
    return res.status(409).json({ error: 'El email ya está registrado' });
  run('INSERT INTO clientes(nombre,email,telefono)VALUES(?,?,?)', [nombre, email, telefono || '']);
  res.status(201).json({ mensaje: 'Cliente creado', id: lastInsertRowid() });
};

const updateCliente = (req, res) => {
  const { nombre, email, telefono } = req.body;
  const { get, run } = getDb();
  if (!get('SELECT id FROM clientes WHERE id=?', [req.params.id]))
    return res.status(404).json({ error: 'Cliente no encontrado' });
  run('UPDATE clientes SET nombre=?,email=?,telefono=? WHERE id=?',
    [nombre, email, telefono, req.params.id]);
  res.json({ mensaje: 'Cliente actualizado' });
};

const deleteCliente = (req, res) => {
  const { run } = getDb();
  run('DELETE FROM clientes WHERE id=?', [req.params.id]);
  res.json({ mensaje: 'Cliente eliminado' });
};

// ══════════════════════════════════════════════
// CATEGORIAS
// ══════════════════════════════════════════════

const getCategorias = (req, res) => {
  const { all } = getDb();
  res.json(all('SELECT * FROM categorias ORDER BY nombre'));
};

// ══════════════════════════════════════════════
// VENTAS  (TRANSACCIÓN + TRIGGER)
// ══════════════════════════════════════════════

/**
 * registrarVenta implementa un "Stored Procedure":
 *  BEGIN → INSERT venta → INSERT detalles (trigger descuenta stock) → UPDATE total → COMMIT
 *  En cualquier error → ROLLBACK automático
 */
const registrarVenta = (req, res) => {
  const { id_cliente, items } = req.body;
  if (!id_cliente || !Array.isArray(items) || items.length === 0)
    return res.status(400).json({ error: 'id_cliente e items requeridos' });

  const { get, run, lastInsertRowid, transaction } = getDb();

  const realizarVenta = transaction(() => {
    if (!get('SELECT id FROM clientes WHERE id=?', [id_cliente]))
      throw new Error('Cliente no encontrado');

    // INSERT cabecera
    run('INSERT INTO ventas(id_cliente,id_usuario,total)VALUES(?,?,0)',
      [id_cliente, req.user.id]);
    const id_venta = lastInsertRowid();

    let total = 0;

    for (const item of items) {
      const prod = get('SELECT precio,stock,nombre FROM productos WHERE id=?', [item.id_producto]);
      if (!prod) throw new Error(`Producto ${item.id_producto} no encontrado`);

      // El trigger verifica stock y descuenta; si falla lanza ABORT
      run('INSERT INTO detalle_ventas(id_venta,id_producto,cantidad,precio_unit)VALUES(?,?,?,?)',
        [id_venta, item.id_producto, item.cantidad, prod.precio]);

      total += prod.precio * item.cantidad;
    }

    run('UPDATE ventas SET total=? WHERE id=?', [total, id_venta]);
    return { id_venta, total };
  });

  try {
    const r = realizarVenta();
    res.status(201).json({ mensaje: 'Venta registrada', ...r });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

const getVentas = (req, res) => {
  const { all } = getDb();
  res.json(all(`SELECT v.*,c.nombre AS cliente,u.nombre AS vendedor
    FROM ventas v JOIN clientes c ON v.id_cliente=c.id JOIN usuarios u ON v.id_usuario=u.id
    ORDER BY v.id DESC`));
};

const getVentaById = (req, res) => {
  const { get, all } = getDb();
  const v = get(`SELECT v.*,c.nombre AS cliente,u.nombre AS vendedor
    FROM ventas v JOIN clientes c ON v.id_cliente=c.id JOIN usuarios u ON v.id_usuario=u.id
    WHERE v.id=?`, [req.params.id]);
  if (!v) return res.status(404).json({ error: 'Venta no encontrada' });
  const detalle = all(`SELECT dv.*,p.nombre AS producto FROM detalle_ventas dv
    JOIN productos p ON dv.id_producto=p.id WHERE dv.id_venta=?`, [req.params.id]);
  res.json({ ...v, detalle });
};

const anularVenta = (req, res) => {
  const { get, run, transaction } = getDb();
  const venta = get('SELECT * FROM ventas WHERE id=?', [req.params.id]);
  if (!venta) return res.status(404).json({ error: 'Venta no encontrada' });
  if (venta.estado === 'anulada') return res.status(400).json({ error: 'La venta ya está anulada' });

  const { all } = getDb();

  const anular = transaction(() => {
    const items = all('SELECT * FROM detalle_ventas WHERE id_venta=?', [req.params.id]);
    items.forEach(item =>
      run('UPDATE productos SET stock=stock+? WHERE id=?', [item.cantidad, item.id_producto]));
    run("UPDATE ventas SET estado='anulada' WHERE id=?", [req.params.id]);
  });

  try {
    anular();
    res.json({ mensaje: 'Venta anulada y stock repuesto' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ══════════════════════════════════════════════
// STATS
// ══════════════════════════════════════════════

const getStats = (req, res) => {
  const { get, all } = getDb();
  res.json({
    totalVentas:    get("SELECT COUNT(*) AS c FROM ventas WHERE estado='completada'").c,
    ingresoTotal:   get("SELECT IFNULL(SUM(total),0) AS s FROM ventas WHERE estado='completada'").s,
    totalProductos: get('SELECT COUNT(*) AS c FROM productos').c,
    totalClientes:  get('SELECT COUNT(*) AS c FROM clientes').c,
    ventasRecientes: all(`SELECT v.id,c.nombre AS cliente,v.total,v.fecha_venta
      FROM ventas v JOIN clientes c ON v.id_cliente=c.id
      WHERE v.estado='completada' ORDER BY v.id DESC LIMIT 5`),
    topProductos: all(`SELECT p.nombre,SUM(dv.cantidad) AS vendidos
      FROM detalle_ventas dv JOIN productos p ON dv.id_producto=p.id
      JOIN ventas v ON dv.id_venta=v.id WHERE v.estado='completada'
      GROUP BY p.id ORDER BY vendidos DESC LIMIT 5`),
    stockBajo: all('SELECT nombre,stock FROM productos WHERE stock<=5 ORDER BY stock ASC'),
  });
};

module.exports = {
  register, login,
  getProductos, getProductoById, createProducto, updateProducto, deleteProducto,
  getClientes, getClienteById, createCliente, updateCliente, deleteCliente,
  getCategorias,
  registrarVenta, getVentas, getVentaById, anularVenta,
  getStats,
};
