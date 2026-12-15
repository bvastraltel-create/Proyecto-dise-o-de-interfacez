const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcrypt');
const pool = require('./config/db');
require('dotenv').config();

const authRoutes = require('./routes/auth.routes');
const adminRoutes = require('./routes/admin.routes');
const socioRoutes = require('./routes/socio.routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, '../public')));

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/socio', socioRoutes);

async function inicializarSeeders() {
  try {
    const hashReal = await bcrypt.hash('password', 10);
    await pool.query(
      `UPDATE usuarios 
       SET password_hash = $1 
       WHERE correo IN ('admin@asociacion.org', 'carlos.ruiz@correo.com', 'mariana.lopez@correo.com')`,
      [hashReal]
    );
  } catch (err) {
    console.error('Aviso al actualizar seeders:', err.message);
  }
}

app.listen(PORT, async () => {
  await inicializarSeeders();
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});