document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const correo = document.getElementById('correo').value;
  const password = document.getElementById('password').value;
  const errorBox = document.getElementById('loginError');
  errorBox.style.display = 'none';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo, password })
    });
    const data = await res.json();

    if (!res.ok) {
      errorBox.textContent = data.error || 'Error al iniciar sesión.';
      errorBox.style.display = 'block';
      return;
    }

    localStorage.setItem('token', data.token);
    localStorage.setItem('usuario', JSON.stringify(data.usuario));

    window.location.href = data.usuario.rol === 'ADMIN' ? 'admin-dashboard.html' : 'socio-portal.html';
  } catch (err) {
    errorBox.textContent = 'No se pudo conectar con el servidor.';
    errorBox.style.display = 'block';
  }
});