const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { JWT_SECRET } = require('../middlewares/authMiddleware');

const router = express.Router();

router.post('/login', async (req, res) => {
  const { correo, password } = req.body;

  try {
    const result = await pool.query(
      'SELECT id_usuario, numero_socio, nombre_completo, correo, password_hash, rol, activo FROM usuarios WHERE correo = $1',
      [correo]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Credenciales inválidas.' });
    }

    const user = result.rows[0];
    if (!user.activo) {
      return res.status(403).json({ error: 'Usuario inactivo en la asociación.' });
    }

    const passwordValida = await bcrypt.compare(password, user.password_hash);
    if (!passwordValida) {
      return res.status(401).json({ error: 'Credenciales inválidas.' });
    }

    const token = jwt.sign(
      { id_usuario: user.id_usuario, rol: user.rol, nombre_completo: user.nombre_completo, numero_socio: user.numero_socio },
      JWT_SECRET,
      { expiresIn: '4h' }
    );

    res.json({
      token,
      usuario: {
        id_usuario: user.id_usuario,
        numero_socio: user.numero_socio,
        nombre_completo: user.nombre_completo,
        rol: user.rol
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error interno al autenticar.' });
  }
});

module.exports = router;