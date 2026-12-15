const token = localStorage.getItem('token');
const usuario = JSON.parse(localStorage.getItem('usuario') || '{}');

if (!token || usuario.rol !== 'MIEMBRO') window.location.href = 'index.html';
document.getElementById('btnLogout').onclick = () => { localStorage.clear(); window.location.href = 'index.html'; };

async function cargarEstadoCuenta() {
  const res = await fetch('/api/socio/estado-cuenta', {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  if (!res.ok) return;
  const data = await res.json();

  document.getElementById('socioInfo').textContent = `${data.perfil.numero_socio} · ${data.perfil.nombre_completo}`;
  document.getElementById('socioCuotaBase').textContent = `$${Number(data.perfil.cuota_mensual_base).toFixed(2)}`;

  const totalPagado = data.cargos.reduce((acc, c) => acc + Number(c.monto_pagado), 0);
  const totalPendiente = data.cargos.reduce((acc, c) => acc + Number(c.saldo_pendiente), 0);

  document.getElementById('socioPagado').textContent = `$${totalPagado.toFixed(2)}`;
  document.getElementById('socioPendiente').textContent = `$${totalPendiente.toFixed(2)}`;

  document.getElementById('tablaCargosSocio').innerHTML = data.cargos.map(c => `
    <tr>
      <td>${c.tipo_cargo}</td>
      <td>${c.concepto}</td>
      <td>${c.fecha_emision.split('T')[0]}</td>
      <td>$${Number(c.monto_total).toFixed(2)}</td>
      <td>$${Number(c.monto_pagado).toFixed(2)}</td>
      <td>$${Number(c.saldo_pendiente).toFixed(2)}</td>
      <td><span class="badge badge-${c.estatus.toLowerCase()}">${c.estatus}</span></td>
    </tr>
  `).join('');

  document.getElementById('tablaPagosSocio').innerHTML = data.pagos.map(p => `
    <tr>
      <td>#${p.id_pago}</td>
      <td>${new Date(p.fecha_pago).toLocaleString()}</td>
      <td>${p.concepto}</td>
      <td>${p.metodo_pago}</td>
      <td>${p.referencia || '-'}</td>
      <td class="text-success">$${Number(p.monto_abonado).toFixed(2)}</td>
    </tr>
  `).join('');
}

cargarEstadoCuenta();