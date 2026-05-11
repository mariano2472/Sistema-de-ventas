require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const { initDb } = require('./db');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth',       require('./routes/auth'));
app.use('/api/productos',  require('./routes/productos'));
app.use('/api/clientes',   require('./routes/clientes'));
app.use('/api/ventas',     require('./routes/ventas'));
app.use('/api/categorias', require('./routes/categorias'));
app.use('/api/stats',      require('./routes/stats'));

app.get('*', (req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;

(async () => {
  await initDb();
  app.listen(PORT, () =>
    console.log(`🚀 TechStore en http://localhost:${PORT}`));
})();
