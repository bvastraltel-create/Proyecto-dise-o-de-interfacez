const token = localStorage.getItem('token');
const usuario = JSON.parse(localStorage.getItem('usuario') || '{}');

if (!token || usuario.rol !== 'ADMIN') window.location.href = 'index.html';
document.getElementById('btnLogout').onclick = () => { localStorage.clear(); window.location.href = 'index.html'; };

let ultimoCorte = null;

document.getElementById('formCorte').addEventListener('submit', async (e) => {
  e.preventDefault();
  const inicio = document.getElementById('fechaInicio').value;
  const fin = document.getElementById('fechaFin').value;

  const res = await fetch(`/api/admin/corte-caja?inicio=${inicio}&fin=${fin}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error);

  ultimoCorte = { inicio, fin, ...data };
  document.getElementById('corteInicial').textContent = `$${Number(data.resumen.saldo_inicial).toFixed(2)}`;
  document.getElementById('corteIngresos').textContent = `+$${Number(data.resumen.ingresos_periodo).toFixed(2)}`;
  document.getElementById('corteEgresos').textContent = `-$${Number(data.resumen.egresos_periodo).toFixed(2)}`;
  document.getElementById('corteNeto').textContent = `$${Number(data.resumen.flujo_neto).toFixed(2)}`;
  document.getElementById('corteFinal').textContent = `$${Number(data.resumen.saldo_final_caja).toFixed(2)}`;

  document.getElementById('tablaIngresos').innerHTML = data.ingresos.map(i => `
    <tr>
      <td>${new Date(i.fecha_pago).toLocaleDateString()}</td>
      <td>${i.socio}</td>
      <td>${i.concepto}</td>
      <td>${i.metodo_pago}</td>
      <td class="text-success">$${Number(i.monto_abonado).toFixed(2)}</td>
    </tr>
  `).join('');

  document.getElementById('tablaEgresos').innerHTML = data.egresos.map(eg => `
    <tr>
      <td>${new Date(eg.fecha_egreso).toLocaleDateString()}</td>
      <td>${eg.categoria}</td>
      <td>${eg.concepto}</td>
      <td>${eg.comprobante_ref || '-'}</td>
      <td class="text-danger">$${Number(eg.monto).toFixed(2)}</td>
    </tr>
  `).join('');
});

document.getElementById('btnCsv').addEventListener('click', () => {
  if (!ultimoCorte) return alert('Primero genera un corte de caja.');
  const r = ultimoCorte.resumen;
  const csv = [
    'Concepto,Monto',
    `Saldo Inicial,${r.saldo_inicial}`,
    `Ingresos Periodo,${r.ingresos_periodo}`,
    `Egresos Periodo,${r.egresos_periodo}`,
    `Flujo Neto,${r.flujo_neto}`,
    `Saldo Final Caja,${r.saldo_final_caja}`
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `corte_caja_${ultimoCorte.inicio}_a_${ultimoCorte.fin}.csv`;
  link.click();
});