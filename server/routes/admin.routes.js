const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('../config/db');
const { verificarToken, soloAdmin } = require('../middlewares/authMiddleware');

const router = express.Router();
router.use(verificarToken, soloAdmin);

router.get('/resumen', async (req, res) => {
  try {
    const balance = await pool.query(`
      SELECT
        COALESCE((SELECT SUM(monto_total_recibido) FROM pagos), 0) AS total_recaudado,
        COALESCE((SELECT SUM(monto) FROM egresos), 0) AS total_gastado,
        COALESCE((SELECT SUM(monto_total_recibido) FROM pagos), 0) - COALESCE((SELECT SUM(monto) FROM egresos), 0) AS fondo_disponible
    `);

    const socios = await pool.query(
      "SELECT id_usuario, numero_socio, nombre_completo, cuota_mensual_base FROM usuarios WHERE rol = 'MIEMBRO' AND activo = TRUE ORDER BY numero_socio"
    );

    const cargos = await pool.query(`
      SELECT c.id_cargo, c.id_usuario, u.numero_socio, u.nombre_completo, c.tipo_cargo, c.concepto, c.monto_total, c.monto_pagado, c.saldo_pendiente, c.estatus
      FROM cargos c
      JOIN usuarios u ON c.id_usuario = u.id_usuario
      WHERE c.estatus != 'LIQUIDADO'
      ORDER BY c.fecha_emision DESC
    `);

    res.json({
      balance: balance.rows[0],
      socios: socios.rows,
      cargosPendientes: cargos.rows
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al cargar resumen administrativo.' });
  }
});

router.post('/socios', async (req, res) => {
  const { numero_socio, nombre_completo, correo, password, cuota_mensual_base } = req.body;
  try {
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO usuarios (numero_socio, nombre_completo, correo, password_hash, rol, cuota_mensual_base)
       VALUES ($1, $2, $3, $4, 'MIEMBRO', $5)`,
      [numero_socio, nombre_completo, correo, hash, cuota_mensual_base]
    );
    res.status(201).json({ mensaje: 'Socio registrado correctamente.' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/cargos', async (req, res) => {
  const { id_usuario, tipo_cargo, concepto, periodo_mes, periodo_anio, monto_total, fecha_vencimiento } = req.body;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (id_usuario === 'ALL') {
      const miembros = await client.query("SELECT id_usuario, cuota_mensual_base FROM usuarios WHERE rol = 'MIEMBRO' AND activo = TRUE");
      for (const m of miembros.rows) {
        const montoFinal = tipo_cargo === 'CUOTA_MENSUAL' && Number(monto_total) === 0 ? m.cuota_mensual_base : monto_total;
        await client.query(
          `INSERT INTO cargos (id_usuario, tipo_cargo, concepto, periodo_mes, periodo_anio, monto_total, saldo_pendiente, fecha_vencimiento)
           VALUES ($1, $2, $3, $4, $5, $6, $6, $7)`,
          [m.id_usuario, tipo_cargo, concepto, periodo_mes || null, periodo_anio || null, montoFinal, fecha_vencimiento || null]
        );
      }
    } else {
      await client.query(
        `INSERT INTO cargos (id_usuario, tipo_cargo, concepto, periodo_mes, periodo_anio, monto_total, saldo_pendiente, fecha_vencimiento)
         VALUES ($1, $2, $3, $4, $5, $6, $6, $7)`,
        [id_usuario, tipo_cargo, concepto, periodo_mes || null, periodo_anio || null, monto_total, fecha_vencimiento || null]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ mensaje: 'Cargo(s) generado(s) exitosamente.' });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: error.message });
  } finally {
    client.release();
  }
});

router.post('/pagos', async (req, res) => {
  const { id_usuario, id_cargo, monto_abonado, metodo_pago, referencia } = req.body;
  const registrado_por = req.usuario.id_usuario;

  try {
    await pool.query(
      'CALL sp_registrar_abono($1, $2, $3, $4, $5, $6)',
      [id_usuario, registrado_por, id_cargo, monto_abonado, metodo_pago, referencia || null]
    );
    res.status(201).json({ mensaje: 'Abono registrado y saldo actualizado.' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/egresos', async (req, res) => {
  const { concepto, categoria, monto, comprobante_ref } = req.body;
  const registrado_por = req.usuario.id_usuario;

  try {
    await pool.query(
      `INSERT INTO egresos (registrado_por, concepto, categoria, monto, comprobante_ref)
       VALUES ($1, $2, $3, $4, $5)`,
      [registrado_por, concepto, categoria, monto, comprobante_ref || null]
    );
    res.status(201).json({ mensaje: 'Egreso registrado y descontado del fondo.' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/corte-caja', async (req, res) => {
  const { inicio, fin } = req.query;
  if (!inicio || !fin) {
    return res.status(400).json({ error: 'Debe especificar fecha de inicio y fecha fin.' });
  }

  try {
    const resumen = await pool.query('SELECT * FROM fn_corte_caja($1, $2)', [inicio, fin]);

    const ingresos = await pool.query(`
      SELECT p.id_pago, p.fecha_pago, u.nombre_completo AS socio, c.concepto, p.metodo_pago, dp.monto_abonado
      FROM detalle_pagos dp
      JOIN pagos p ON dp.id_pago = p.id_pago
      JOIN cargos c ON dp.id_cargo = c.id_cargo
      JOIN usuarios u ON p.id_usuario = u.id_usuario
      WHERE DATE(p.fecha_pago) BETWEEN $1 AND $2
      ORDER BY p.fecha_pago ASC
    `, [inicio, fin]);

    const egresos = await pool.query(`
      SELECT id_egreso, fecha_egreso, categoria, concepto, comprobante_ref, monto
      FROM egresos
      WHERE DATE(fecha_egreso) BETWEEN $1 AND $2
      ORDER BY fecha_egreso ASC
    `, [inicio, fin]);

    res.json({
      resumen: resumen.rows[0],
      ingresos: ingresos.rows,
      egresos: egresos.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;