const express = require('express');
const pool = require('../config/db');
const { verificarToken, soloMiembro } = require('../middlewares/authMiddleware');

const router = express.Router();
router.use(verificarToken, soloMiembro);

router.get('/estado-cuenta', async (req, res) => {
  const idUsuario = req.usuario.id_usuario;

  try {
    const perfil = await pool.query(
      'SELECT numero_socio, nombre_completo, correo, cuota_mensual_base FROM usuarios WHERE id_usuario = $1',
      [idUsuario]
    );

    const cargos = await pool.query(
      `SELECT id_cargo, tipo_cargo, concepto, fecha_emision, fecha_vencimiento, monto_total, monto_pagado, saldo_pendiente, estatus
       FROM cargos WHERE id_usuario = $1 ORDER BY fecha_emision DESC`,
      [idUsuario]
    );

    const pagos = await pool.query(
      `SELECT p.id_pago, p.fecha_pago, c.concepto, p.metodo_pago, p.referencia, dp.monto_abonado
       FROM detalle_pagos dp
       JOIN pagos p ON dp.id_pago = p.id_pago
       JOIN cargos c ON dp.id_cargo = c.id_cargo
       WHERE p.id_usuario = $1 ORDER BY p.fecha_pago DESC`,
      [idUsuario]
    );

    res.json({
      perfil: perfil.rows[0],
      cargos: cargos.rows,
      pagos: pagos.rows
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al consultar tu estado de cuenta.' });
  }
});

module.exports = router;