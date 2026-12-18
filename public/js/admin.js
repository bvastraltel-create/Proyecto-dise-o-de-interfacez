const token = localStorage.getItem('token');
const usuario = JSON.parse(localStorage.getItem('usuario') || '{}');

if (!token || usuario.rol !== 'ADMIN') window.location.href = 'index.html';

document.getElementById('adminNombre').textContent = `Admin: ${usuario.nombre_completo}`;
document.getElementById('btnLogout').onclick = () => { localStorage.clear(); window.location.href = 'index.html'; };

function activarTab(tabId) {
  const panel = document.getElementById(tabId);
  if (!panel) return;

  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item[data-tab]').forEach(b => b.classList.remove('active'));

  panel.classList.add('active');
  const botonActivo = document.querySelector(`.nav-item[data-tab="${tabId}"]`);
  if (botonActivo) botonActivo.classList.add('active');
}

document.querySelectorAll('.nav-item[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => activarTab(btn.dataset.tab));
});

if (window.location.hash) {
  activarTab(window.location.hash.substring(1));
}

const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };
let todosLosCargosPendientes = [];

function filtrarCargosPorSocio() {
  const idSocioSeleccionado = Number(document.getElementById('abonoSocio').value);
  const selCargo = document.getElementById('abonoCargo');
  const cargosDelSocio = todosLosCargosPendientes.filter(c => Number(c.id_usuario) === idSocioSeleccionado);

  if (cargosDelSocio.length === 0) {
    selCargo.innerHTML = '<option value="">-- Este socio no tiene adeudos pendientes --</option>';
    selCargo.disabled = true;
  } else {
    selCargo.disabled = false;
    selCargo.innerHTML = cargosDelSocio.map(c =>
      `<option value="${c.id_cargo}">${c.concepto} (Saldo pendiente: $${Number(c.saldo_pendiente).toFixed(2)})</option>`
    ).join('');
  }
}

document.getElementById('abonoSocio').addEventListener('change', filtrarCargosPorSocio);

async function cargarDatos() {
  const res = await fetch('/api/admin/resumen', { headers });
  if (!res.ok) return;
  const data = await res.json();

  document.getElementById('kpiRecaudado').textContent = `$${Number(data.balance.total_recaudado).toFixed(2)}`;
  document.getElementById('kpiGastado').textContent = `$${Number(data.balance.total_gastado).toFixed(2)}`;
  document.getElementById('kpiDisponible').textContent = `$${Number(data.balance.fondo_disponible).toFixed(2)}`;

  const opcionesSocios = data.socios.map(s => `<option value="${s.id_usuario}">${s.numero_socio} - ${s.nombre_completo}</option>`).join('');

  document.getElementById('cargoSocio').innerHTML = '<option value="ALL">-- Todo el Padrón Activo --</option>' + opcionesSocios;
  document.getElementById('abonoSocio').innerHTML = opcionesSocios;

  document.getElementById('tablaSocios').innerHTML = data.socios.map(s => `
    <tr>
      <td><strong>${s.numero_socio}</strong></td>
      <td>${s.nombre_completo}</td>
      <td>$${Number(s.cuota_mensual_base).toFixed(2)}</td>
    </tr>
  `).join('');

  todosLosCargosPendientes = data.cargosPendientes;
  filtrarCargosPorSocio();

  document.getElementById('tablaCargosPendientes').innerHTML = todosLosCargosPendientes.map(c => `
    <tr>
      <td>${c.numero_socio}</td>
      <td>${c.nombre_completo}</td>
      <td>${c.tipo_cargo}</td>
      <td>${c.concepto}</td>
      <td>$${Number(c.monto_total).toFixed(2)}</td>
      <td class="text-success">$${Number(c.monto_pagado).toFixed(2)}</td>
      <td class="text-danger">$${Number(c.saldo_pendiente).toFixed(2)}</td>
      <td><span class="badge badge-${c.estatus.toLowerCase()}">${c.estatus}</span></td>
    </tr>
  `).join('');
}

document.getElementById('formCargo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/cargos', {
    method: 'POST', headers,
    body: JSON.stringify({
      id_usuario: document.getElementById('cargoSocio').value,
      tipo_cargo: document.getElementById('cargoTipo').value,
      concepto: document.getElementById('cargoConcepto').value,
      monto_total: document.getElementById('cargoMonto').value
    })
  });
  const data = await res.json();
  alert(data.mensaje || data.error);
  if (res.ok) { e.target.reset(); cargarDatos(); activarTab('tab-balance'); }
});

document.getElementById('formAbono').addEventListener('submit', async (e) => {
  e.preventDefault();
  const idCargo = document.getElementById('abonoCargo').value;
  if (!idCargo) return alert('El socio seleccionado no tiene cargos pendientes por abonar.');

  const res = await fetch('/api/admin/pagos', {
    method: 'POST', headers,
    body: JSON.stringify({
      id_usuario: document.getElementById('abonoSocio').value,
      id_cargo: idCargo,
      monto_abonado: document.getElementById('abonoMonto').value,
      metodo_pago: document.getElementById('abonoMetodo').value,
      referencia: document.getElementById('abonoReferencia').value
    })
  });
  const data = await res.json();
  alert(data.mensaje || data.error);
  if (res.ok) { e.target.reset(); cargarDatos(); activarTab('tab-balance'); }
});

document.getElementById('formEgreso').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/egresos', {
    method: 'POST', headers,
    body: JSON.stringify({
      concepto: document.getElementById('egresoConcepto').value,
      categoria: document.getElementById('egresoCategoria').value,
      monto: document.getElementById('egresoMonto').value,
      comprobante_ref: document.getElementById('egresoComprobante').value
    })
  });
  const data = await res.json();
  alert(data.mensaje || data.error);
  if (res.ok) { e.target.reset(); cargarDatos(); activarTab('tab-balance'); }
});

document.getElementById('formNuevoSocio').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/socios', {
    method: 'POST', headers,
    body: JSON.stringify({
      numero_socio: document.getElementById('socioMatricula').value,
      nombre_completo: document.getElementById('socioNombre').value,
      correo: document.getElementById('socioCorreo').value,
      password: document.getElementById('socioPass').value,
      cuota_mensual_base: document.getElementById('socioCuota').value
    })
  });
  const data = await res.json();
  alert(data.mensaje || data.error);
  if (res.ok) { e.target.reset(); cargarDatos(); }
});

cargarDatos();