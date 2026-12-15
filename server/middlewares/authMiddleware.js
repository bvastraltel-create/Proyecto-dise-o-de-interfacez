const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'clave_secreta_isc_7mo_semestre';

function verificarToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Acceso denegado. Token no proporcionado.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.usuario = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Token inválido o expirado.' });
  }
}

function soloAdmin(req, res, next) {
  if (req.usuario.rol !== 'ADMIN') {
    return res.status(403).json({ error: 'Acceso prohibido: se requiere rol de Administrador.' });
  }
  next();
}

function soloMiembro(req, res, next) {
  if (req.usuario.rol !== 'MIEMBRO') {
    return res.status(403).json({ error: 'Acceso exclusivo para miembros.' });
  }
  next();
}

module.exports = { verificarToken, soloAdmin, soloMiembro, JWT_SECRET };