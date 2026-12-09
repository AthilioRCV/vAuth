/*
 * vAuth - Painel de gerenciamento (login)
 * Desenvolvido por Lucao (AthilioDev)
 */

(() => {
  const form = document.getElementById('login-form');
  const senha = document.getElementById('password');
  const erro = document.getElementById('login-error');
  const botao = document.getElementById('login-btn');

  /** Só permite redirecionar para caminhos internos do painel. */
  function destino() {
    const next = new URLSearchParams(location.search).get('next') || '/panel';
    return next.startsWith('/panel') ? next : '/panel';
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erro.textContent = '';
    if (!senha.value) {
      erro.textContent = 'Digite a senha.';
      return;
    }
    botao.disabled = true;
    botao.textContent = 'Entrando...';
    try {
      const resp = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ password: senha.value }),
      });
      const dados = await resp.json().catch(() => ({}));
      if (resp.ok && dados.ok) {
        location.replace(destino());
        return;
      }
      erro.textContent = dados.message || 'Não foi possível entrar.';
      senha.select();
    } catch {
      erro.textContent = 'Sem conexão com o servidor.';
    } finally {
      botao.disabled = false;
      botao.textContent = 'Entrar';
    }
  });
})();
