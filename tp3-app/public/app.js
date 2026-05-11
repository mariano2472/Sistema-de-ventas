/* ══════════════════════════════════════════════════
   TechStore – app.js  (Vanilla JS, no frameworks)
═══════════════════════════════════════════════════ */

const API = '';  // mismo origen

// ── Estado global ─────────────────────────────────
let token   = localStorage.getItem('ts_token')   || '';
let usuario = JSON.parse(localStorage.getItem('ts_user') || 'null');
let allProductos = [];
let allClientes  = [];

// ── Helpers HTTP ──────────────────────────────────
async function api(method, path, body) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error en el servidor');
  return data;
}

// ── Toast ─────────────────────────────────────────
function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ── Auth tabs ─────────────────────────────────────
function showTab(tab) {
  document.getElementById('tab-login').classList.toggle('hidden', tab !== 'login');
  document.getElementById('tab-register').classList.toggle('hidden', tab !== 'register');
  document.querySelectorAll('.tab-btn').forEach((b, i) => {
    b.classList.toggle('active', (i === 0) === (tab === 'login'));
  });
}

async function doLogin() {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-pass').value;
  const errEl    = document.getElementById('login-err');
  errEl.classList.add('hidden');
  try {
    const data = await api('POST', '/api/auth/login', { email, password });
    token   = data.token;
    usuario = data.usuario;
    localStorage.setItem('ts_token', token);
    localStorage.setItem('ts_user', JSON.stringify(usuario));
    enterApp();
  } catch (e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
}

async function doRegister() {
  const nombre   = document.getElementById('reg-nombre').value.trim();
  const email    = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-pass').value;
  const errEl    = document.getElementById('reg-err');
  errEl.classList.add('hidden');
  try {
    await api('POST', '/api/auth/register', { nombre, email, password });
    toast('Cuenta creada. Iniciá sesión.');
    showTab('login');
    document.getElementById('login-email').value = email;
  } catch (e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
}

function doLogout() {
  token = '';
  usuario = null;
  localStorage.removeItem('ts_token');
  localStorage.removeItem('ts_user');
  document.getElementById('auth-screen').style.display = 'flex';
  document.getElementById('app-screen').style.display  = 'none';
}

// ── Entrar a la app ────────────────────────────────
function enterApp() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app-screen').style.display  = 'block';
  document.getElementById('user-name').textContent   = usuario.nombre;
  document.getElementById('user-role').textContent   = usuario.rol;
  document.getElementById('user-avatar').textContent = usuario.nombre[0].toUpperCase();
  navigate('dashboard');
}

// ── Navegación ────────────────────────────────────
function navigate(section) {
  ['dashboard','productos','clientes','ventas'].forEach(s => {
    document.getElementById(`section-${s}`).classList.add('hidden');
    document.getElementById(`nav-${s}`).classList.remove('active');
  });
  document.getElementById(`section-${section}`).classList.remove('hidden');
  document.getElementById(`nav-${section}`).classList.add('active');

  const loaders = { dashboard: loadDashboard, productos: loadProductos, clientes: loadClientes, ventas: loadVentas };
  loaders[section]?.();
}

// ── Modal helpers ─────────────────────────────────
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }
function openModal(id)  { document.getElementById(id).classList.remove('hidden'); }

// ── Filter table ──────────────────────────────────
function filterTable(input, tbodyId) {
  const q = input.value.toLowerCase();
  document.querySelectorAll(`#${tbodyId} tr`).forEach(tr => {
    tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

// ══════════════════════════════════════════════════
// DASHBOARD
// ══════════════════════════════════════════════════
async function loadDashboard() {
  try {
    const s = await api('GET', '/api/stats');
    const grid = document.getElementById('stats-grid');
    grid.innerHTML = `
      <!-- Stat cards -->
      <div class="bento-card">
        <div class="stat-icon">🛒</div>
        <div class="stat-label">Ventas totales</div>
        <div class="stat-value purple">${s.totalVentas}</div>
      </div>
      <div class="bento-card">
        <div class="stat-icon">💵</div>
        <div class="stat-label">Ingresos totales</div>
        <div class="stat-value green">$${Number(s.ingresoTotal).toLocaleString('es-AR', {minimumFractionDigits:2})}</div>
      </div>
      <div class="bento-card">
        <div class="stat-icon">📦</div>
        <div class="stat-label">Productos</div>
        <div class="stat-value">${s.totalProductos}</div>
      </div>
      <div class="bento-card">
        <div class="stat-icon">👥</div>
        <div class="stat-label">Clientes</div>
        <div class="stat-value">${s.totalClientes}</div>
      </div>

      <!-- Ventas recientes -->
      <div class="bento-card bento-span2">
        <div class="stat-label" style="margin-bottom:16px">Ventas recientes</div>
        ${s.ventasRecientes.length === 0
          ? '<p style="color:var(--muted);font-size:13px">Sin ventas aún</p>'
          : s.ventasRecientes.map(v => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">
              <span style="color:var(--muted)">#${v.id}</span>
              <span>${v.cliente}</span>
              <span style="color:var(--accent3);font-weight:600">$${Number(v.total).toFixed(2)}</span>
              <span style="color:var(--muted)">${v.fecha_venta?.slice(0,10)}</span>
            </div>`).join('')}
      </div>

      <!-- Top productos -->
      <div class="bento-card bento-span2">
        <div class="stat-label" style="margin-bottom:16px">Productos más vendidos</div>
        ${s.topProductos.length === 0
          ? '<p style="color:var(--muted);font-size:13px">Sin datos</p>'
          : (() => {
              const max = Math.max(...s.topProductos.map(p => p.vendidos), 1);
              return s.topProductos.map(p => `
                <div class="mini-bar-row">
                  <span class="mini-bar-label" title="${p.nombre}">${p.nombre}</span>
                  <div class="mini-bar-track"><div class="mini-bar-fill" style="width:${(p.vendidos/max*100).toFixed(0)}%"></div></div>
                  <span class="mini-bar-val">${p.vendidos}</span>
                </div>`).join('');
            })()}
      </div>

      <!-- Stock bajo -->
      <div class="bento-card bento-span4">
        <div class="stat-label" style="margin-bottom:12px">⚠️ Productos con stock bajo (≤ 5 unidades)</div>
        ${s.stockBajo.length === 0
          ? '<span style="color:var(--accent3);font-size:13px">✔ Todos los productos tienen stock suficiente</span>'
          : s.stockBajo.map(p => `
              <span class="badge badge-red" style="margin-right:8px;margin-bottom:6px">${p.nombre} — ${p.stock} u.</span>`).join('')}
      </div>
    `;
  } catch (e) {
    toast(e.message, 'error');
  }
}

// ══════════════════════════════════════════════════
// PRODUCTOS
// ══════════════════════════════════════════════════
async function loadProductos() {
  try {
    allProductos = await api('GET', '/api/productos');
    const tbody  = document.getElementById('tbl-productos');
    tbody.innerHTML = allProductos.map(p => `
      <tr>
        <td><span class="badge badge-gray">#${p.id}</span></td>
        <td><strong>${p.nombre}</strong><br><span style="font-size:12px;color:var(--muted)">${p.descripcion || ''}</span></td>
        <td><span class="badge badge-purple">${p.categoria}</span></td>
        <td><strong>$${Number(p.precio).toFixed(2)}</strong></td>
        <td class="${p.stock <= 5 ? 'stock-warn' : 'stock-ok'}">${p.stock} u.</td>
        <td style="display:flex;gap:6px">
          <button class="btn btn-ghost btn-sm" onclick="editProducto(${p.id})">✏️</button>
          <button class="btn btn-danger btn-sm" onclick="deleteProducto(${p.id})">🗑</button>
        </td>
      </tr>`).join('');
  } catch (e) { toast(e.message, 'error'); }
}

async function loadCategorias() {
  const cats = await api('GET', '/api/categorias');
  const sel  = document.getElementById('prod-cat');
  sel.innerHTML = cats.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
}

function openProductoModal(prod) {
  document.getElementById('prod-id').value      = prod?.id || '';
  document.getElementById('prod-nombre').value  = prod?.nombre || '';
  document.getElementById('prod-desc').value    = prod?.descripcion || '';
  document.getElementById('prod-precio').value  = prod?.precio || '';
  document.getElementById('prod-stock').value   = prod?.stock ?? '';
  document.getElementById('modal-producto-title').textContent = prod ? 'Editar producto' : 'Nuevo producto';
  loadCategorias().then(() => {
    if (prod) document.getElementById('prod-cat').value = prod.id_categoria;
  });
  openModal('modal-producto');
}

async function editProducto(id) {
  const p = allProductos.find(x => x.id === id);
  openProductoModal(p);
}

async function saveProducto() {
  const id      = document.getElementById('prod-id').value;
  const payload = {
    nombre:      document.getElementById('prod-nombre').value.trim(),
    descripcion: document.getElementById('prod-desc').value.trim(),
    precio:      parseFloat(document.getElementById('prod-precio').value),
    stock:       parseInt(document.getElementById('prod-stock').value),
    id_categoria:parseInt(document.getElementById('prod-cat').value),
  };
  try {
    if (id) await api('PUT',  `/api/productos/${id}`, payload);
    else    await api('POST', '/api/productos',        payload);
    closeModal('modal-producto');
    toast(id ? 'Producto actualizado' : 'Producto creado');
    loadProductos();
  } catch (e) { toast(e.message, 'error'); }
}

async function deleteProducto(id) {
  if (!confirm('¿Eliminar este producto?')) return;
  try {
    await api('DELETE', `/api/productos/${id}`);
    toast('Producto eliminado');
    loadProductos();
  } catch (e) { toast(e.message, 'error'); }
}

// ══════════════════════════════════════════════════
// CLIENTES
// ══════════════════════════════════════════════════
async function loadClientes() {
  try {
    allClientes = await api('GET', '/api/clientes');
    const tbody = document.getElementById('tbl-clientes');
    tbody.innerHTML = allClientes.map(c => `
      <tr>
        <td><span class="badge badge-gray">#${c.id}</span></td>
        <td><strong>${c.nombre}</strong></td>
        <td>${c.email}</td>
        <td>${c.telefono || '—'}</td>
        <td style="color:var(--muted);font-size:13px">${c.fecha_registro?.slice(0,10)}</td>
        <td style="display:flex;gap:6px">
          <button class="btn btn-ghost btn-sm" onclick="editCliente(${c.id})">✏️</button>
          <button class="btn btn-danger btn-sm" onclick="deleteCliente(${c.id})">🗑</button>
        </td>
      </tr>`).join('');
  } catch (e) { toast(e.message, 'error'); }
}

function openClienteModal(cli) {
  document.getElementById('cli-id').value     = cli?.id || '';
  document.getElementById('cli-nombre').value = cli?.nombre || '';
  document.getElementById('cli-email').value  = cli?.email || '';
  document.getElementById('cli-tel').value    = cli?.telefono || '';
  document.getElementById('modal-cliente-title').textContent = cli ? 'Editar cliente' : 'Nuevo cliente';
  openModal('modal-cliente');
}

function editCliente(id) { openClienteModal(allClientes.find(c => c.id === id)); }

async function saveCliente() {
  const id = document.getElementById('cli-id').value;
  const payload = {
    nombre:   document.getElementById('cli-nombre').value.trim(),
    email:    document.getElementById('cli-email').value.trim(),
    telefono: document.getElementById('cli-tel').value.trim(),
  };
  try {
    if (id) await api('PUT',  `/api/clientes/${id}`, payload);
    else    await api('POST', '/api/clientes',        payload);
    closeModal('modal-cliente');
    toast(id ? 'Cliente actualizado' : 'Cliente creado');
    loadClientes();
  } catch (e) { toast(e.message, 'error'); }
}

async function deleteCliente(id) {
  if (!confirm('¿Eliminar este cliente?')) return;
  try {
    await api('DELETE', `/api/clientes/${id}`);
    toast('Cliente eliminado');
    loadClientes();
  } catch (e) { toast(e.message, 'error'); }
}

// ══════════════════════════════════════════════════
// VENTAS
// ══════════════════════════════════════════════════
async function loadVentas() {
  try {
    const ventas = await api('GET', '/api/ventas');
    const tbody  = document.getElementById('tbl-ventas');
    tbody.innerHTML = ventas.map(v => `
      <tr>
        <td><span class="badge badge-gray">#${v.id}</span></td>
        <td><strong>${v.cliente}</strong></td>
        <td style="color:var(--muted)">${v.vendedor}</td>
        <td><strong style="color:var(--accent3)">$${Number(v.total).toFixed(2)}</strong></td>
        <td style="color:var(--muted);font-size:13px">${v.fecha_venta?.slice(0,10)}</td>
        <td><span class="badge ${v.estado==='completada'?'badge-green':'badge-red'}">${v.estado}</span></td>
        <td style="display:flex;gap:6px">
          <button class="btn btn-ghost btn-sm" onclick="verVenta(${v.id})">👁</button>
          ${v.estado==='completada' ? `<button class="btn btn-danger btn-sm" onclick="anularVenta(${v.id})">✕ Anular</button>` : ''}
        </td>
      </tr>`).join('');
  } catch (e) { toast(e.message, 'error'); }
}

// ── Nueva venta ────────────────────────────────────
let ventaItems = [];

async function openVentaModal() {
  ventaItems = [];
  // Carga frescos
  [allProductos, allClientes] = await Promise.all([
    api('GET', '/api/productos'),
    api('GET', '/api/clientes'),
  ]);

  // Selector clientes
  const selCli = document.getElementById('venta-cliente');
  selCli.innerHTML = allClientes.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');

  document.getElementById('venta-items').innerHTML = '';
  document.getElementById('venta-total').textContent = 'Total: $0.00';
  openModal('modal-venta');
  addVentaItem();
}

function addVentaItem() {
  ventaItems.push({ id_producto: allProductos[0]?.id || 1, cantidad: 1 });
  renderVentaItems();
}

function renderVentaItems() {
  const container = document.getElementById('venta-items');
  container.innerHTML = ventaItems.map((item, i) => {
    const prod = allProductos.find(p => p.id === item.id_producto) || {};
    return `
      <div class="item-row">
        <select onchange="updateItem(${i},'prod',this.value)">
          ${allProductos.map(p => `<option value="${p.id}" ${p.id===item.id_producto?'selected':''}>${p.nombre} — $${p.precio.toFixed(2)} (stock: ${p.stock})</option>`).join('')}
        </select>
        <input type="number" min="1" value="${item.cantidad}" onchange="updateItem(${i},'cant',this.value)" />
        <button class="btn btn-danger btn-sm" onclick="removeItem(${i})">✕</button>
      </div>
      <div class="subtotal-row">Subtotal: $${(prod.precio * item.cantidad || 0).toFixed(2)}</div>
    `;
  }).join('');
  updateTotal();
}

function updateItem(i, field, val) {
  if (field === 'prod') ventaItems[i].id_producto = parseInt(val);
  if (field === 'cant') ventaItems[i].cantidad    = parseInt(val) || 1;
  renderVentaItems();
}

function removeItem(i) {
  ventaItems.splice(i, 1);
  renderVentaItems();
}

function updateTotal() {
  const total = ventaItems.reduce((sum, item) => {
    const prod = allProductos.find(p => p.id === item.id_producto);
    return sum + (prod ? prod.precio * item.cantidad : 0);
  }, 0);
  document.getElementById('venta-total').textContent = `Total: $${total.toFixed(2)}`;
}

async function saveVenta() {
  if (ventaItems.length === 0) return toast('Agregá al menos un producto', 'error');
  const id_cliente = parseInt(document.getElementById('venta-cliente').value);
  try {
    const r = await api('POST', '/api/ventas', { id_cliente, items: ventaItems });
    closeModal('modal-venta');
    toast(`Venta #${r.id_venta} registrada — $${Number(r.total).toFixed(2)}`);
    loadVentas();
  } catch (e) { toast(e.message, 'error'); }
}

async function verVenta(id) {
  try {
    const v = await api('GET', `/api/ventas/${id}`);
    document.getElementById('detalle-title').textContent = `Venta #${v.id}`;
    document.getElementById('detalle-body').innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;font-size:13px">
        <div><span style="color:var(--muted)">Cliente:</span><br><strong>${v.cliente}</strong></div>
        <div><span style="color:var(--muted)">Vendedor:</span><br><strong>${v.vendedor}</strong></div>
        <div><span style="color:var(--muted)">Fecha:</span><br>${v.fecha_venta?.slice(0,16)}</div>
        <div><span style="color:var(--muted)">Estado:</span><br><span class="badge ${v.estado==='completada'?'badge-green':'badge-red'}">${v.estado}</span></div>
      </div>
      <table style="width:100%;font-size:13px">
        <thead><tr>
          <th style="text-align:left;padding:8px 0;border-bottom:1px solid var(--border)">Producto</th>
          <th style="text-align:right;padding:8px 0;border-bottom:1px solid var(--border)">Cant.</th>
          <th style="text-align:right;padding:8px 0;border-bottom:1px solid var(--border)">P. Unit.</th>
          <th style="text-align:right;padding:8px 0;border-bottom:1px solid var(--border)">Subtotal</th>
        </tr></thead>
        <tbody>
          ${v.detalle.map(d => `
            <tr>
              <td style="padding:8px 0;border-bottom:1px solid var(--border)">${d.producto}</td>
              <td style="text-align:right;padding:8px 0;border-bottom:1px solid var(--border)">${d.cantidad}</td>
              <td style="text-align:right;padding:8px 0;border-bottom:1px solid var(--border)">$${Number(d.precio_unit).toFixed(2)}</td>
              <td style="text-align:right;padding:8px 0;border-bottom:1px solid var(--border);color:var(--accent3);font-weight:600">$${Number(d.subtotal).toFixed(2)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      <div class="total-row" style="margin-top:16px">Total: $${Number(v.total).toFixed(2)}</div>
    `;
    openModal('modal-detalle-venta');
  } catch (e) { toast(e.message, 'error'); }
}

async function anularVenta(id) {
  if (!confirm(`¿Anular la venta #${id}? El stock será repuesto.`)) return;
  try {
    await api('PUT', `/api/ventas/${id}/anular`);
    toast('Venta anulada y stock repuesto');
    loadVentas();
  } catch (e) { toast(e.message, 'error'); }
}

// ── Inicio ────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  if (token && usuario) {
    enterApp();
  } else {
    document.getElementById('auth-screen').style.display = 'flex';
  }
});
