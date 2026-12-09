/*
 * vAuth - Painel de gerenciamento
 * Desenvolvido por Lucao (AthilioDev)
 *
 * Todo dado vindo da API é inserido com textContent (nunca innerHTML) para evitar XSS.
 */

(() => {
  const $ = (id) => document.getElementById(id);

  const STATUS = {
    ativa: 'Ativa',
    aguardando: 'Aguardando 1º uso',
    expirada: 'Expirada',
    bloqueada: 'Bloqueada',
  };

  const estado = {
    licencas: [],
    filtroStatus: '',
    busca: '',
    atual: null, // key aberta no modal de detalhes
    logsOffset: 0,
  };

  // ---------------------------------------------------------------------------
  // Utilitários
  // ---------------------------------------------------------------------------

  /** Cria um elemento com atributos e filhos (texto ou nós). */
  function el(tag, attrs = {}, ...filhos) {
    const no = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') no.className = v;
      else if (k === 'dataset') Object.assign(no.dataset, v);
      else if (k.startsWith('on')) no.addEventListener(k.slice(2), v);
      else no.setAttribute(k, v);
    }
    for (const f of filhos.flat()) if (f != null) no.append(f instanceof Node ? f : String(f));
    return no;
  }

  const formatarData = (ms) => (ms == null ? '—' : new Date(ms).toLocaleString('pt-BR'));

  function relativo(ms) {
    if (ms == null) return '—';
    const diff = Date.now() - ms;
    if (diff < 60_000) return 'agora';
    const min = Math.floor(diff / 60_000);
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `há ${h} h`;
    return `há ${Math.floor(h / 24)} d`;
  }

  function toast(mensagem, tipo = 'ok') {
    const t = el('div', { class: `toast ${tipo}`, role: 'status' }, mensagem);
    $('toasts').append(t);
    setTimeout(() => t.remove(), 3500);
  }

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      // Fallback para HTTP sem contexto seguro (clipboard API indisponível).
      const area = el('textarea', {}, texto);
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    toast('Key copiada para a área de transferência.');
  }

  /** Chamada à API admin. Redireciona para o login se a sessão expirar. */
  async function api(metodo, caminho, corpo) {
    const resp = await fetch(`/api/admin${caminho}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: metodo === 'GET' ? undefined : JSON.stringify(corpo ?? {}),
    });
    if (resp.status === 401) {
      location.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      throw new Error('Sessão expirada.');
    }
    const dados = await resp.json().catch(() => ({}));
    if (!resp.ok || !dados.ok) throw new Error(dados.message || `Erro HTTP ${resp.status}`);
    return dados;
  }

  /** Confirmação em modal. Retorna uma Promise<boolean>. */
  function confirmar(titulo, texto, rotuloOk = 'Confirmar') {
    return new Promise((resolve) => {
      const dlg = $('confirm-dialog');
      $('confirm-title').textContent = titulo;
      $('confirm-text').textContent = texto;
      $('confirm-ok').textContent = rotuloOk;
      const fim = (valor) => {
        dlg.close();
        $('confirm-ok').onclick = $('confirm-cancel').onclick = null;
        resolve(valor);
      };
      $('confirm-ok').onclick = () => fim(true);
      $('confirm-cancel').onclick = () => fim(false);
      dlg.oncancel = () => fim(false);
      dlg.showModal();
    });
  }

  // ---------------------------------------------------------------------------
  // Licenças
  // ---------------------------------------------------------------------------

  async function carregarLicencas() {
    try {
      const dados = await api('GET', '/licenses');
      estado.licencas = dados.licenses;
      for (const k of ['total', 'ativa', 'aguardando', 'expirada', 'bloqueada']) {
        $(`stat-${k}`).textContent = dados.summary[k];
      }
      renderLicencas();
      if (estado.atual && $('detail-dialog').open) renderDetalhe(estado.atual);
    } catch (e) {
      toast(e.message, 'erro');
    }
  }

  function badge(status) {
    return el('span', { class: `badge ${status}` }, el('span', { class: `dot ${status}` }), STATUS[status] ?? status);
  }

  function renderLicencas() {
    const termo = estado.busca.toLowerCase();
    const lista = estado.licencas.filter((l) => {
      if (estado.filtroStatus && l.status !== estado.filtroStatus) return false;
      if (!termo) return true;
      return [l.key, l.ip, l.note].some((v) => v && v.toLowerCase().includes(termo));
    });

    const corpo = $('licenses-body');
    corpo.replaceChildren(
      ...lista.map((l) =>
        el(
          'tr',
          { onclick: () => abrirDetalhe(l.key) },
          el('td', { 'data-label': 'Key' }, el('span', { class: 'key-cell mono' }, l.key)),
          el('td', { 'data-label': 'Status' }, badge(l.status)),
          el('td', { 'data-label': 'Restante' }, l.remaining),
          el('td', { 'data-label': 'IP', class: 'mono' }, l.ip ?? el('span', { class: 'muted' }, '—')),
          el('td', { 'data-label': 'Nota' }, l.note ?? el('span', { class: 'muted' }, '—')),
          el('td', { 'data-label': 'Último uso', title: formatarData(l.last_seen_at) }, relativo(l.last_seen_at)),
          el(
            'td',
            { class: 'actions' },
            el('button', {
              class: 'btn btn-sm btn-ghost',
              title: 'Copiar key',
              onclick: (ev) => {
                ev.stopPropagation();
                copiar(l.key);
              },
            }, 'Copiar'),
            el('button', {
              class: 'btn btn-sm',
              onclick: (ev) => {
                ev.stopPropagation();
                abrirDetalhe(l.key);
              },
            }, 'Gerenciar')
          )
        )
      )
    );
    $('licenses-empty').classList.toggle('hidden', lista.length > 0);
  }

  function definirFiltro(status) {
    estado.filtroStatus = status;
    $('status-filter').value = status;
    for (const b of document.querySelectorAll('.stat')) b.setAttribute('aria-pressed', String(b.dataset.filter === status));
    renderLicencas();
  }

  // ---------------------------------------------------------------------------
  // Detalhes e ações
  // ---------------------------------------------------------------------------

  function renderDetalhe(key) {
    const l = estado.licencas.find((x) => x.key === key);
    if (!l) {
      $('detail-dialog').close();
      return;
    }
    $('detail-title').textContent = l.key;
    const linhas = [
      ['Status', badge(l.status)],
      ['Tempo restante', l.remaining],
      ['Validade', l.expires_at == null ? 'Permanente' : formatarData(l.expires_at)],
      ['IP vinculado', l.ip ?? 'Nenhum (vincula na 1ª execução)'],
      ['Criada em', formatarData(l.created_at)],
      ['Último uso', l.last_seen_at ? `${formatarData(l.last_seen_at)} (${relativo(l.last_seen_at)})` : '—'],
      ['Última tentativa de IP', l.last_ip_attempt ?? '—'],
      ['Nota', l.note ?? '—'],
    ];
    $('detail-grid').replaceChildren(...linhas.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
    $('act-block').textContent = l.blocked ? 'Desbloquear' : 'Bloquear';
    $('note-input').value = l.note ?? '';
    $('ip-input').placeholder = l.ip ?? 'ex.: 45.10.20.30';
  }

  function abrirDetalhe(key) {
    estado.atual = key;
    renderDetalhe(key);
    $('expand-duration').value = '';
    $('ip-input').value = '';
    const url = new URL(location.href);
    url.searchParams.set('license', key);
    history.replaceState(null, '', url);
    if (!$('detail-dialog').open) $('detail-dialog').showModal();
  }

  /** Executa uma ação sobre a licença aberta e atualiza a tela. */
  async function executar(metodo, caminho, corpo, mensagem) {
    try {
      await api(metodo, caminho, corpo);
      toast(mensagem);
      await carregarLicencas();
      return true;
    } catch (e) {
      toast(e.message, 'erro');
      return false;
    }
  }

  const caminhoAtual = (sufixo = '') => `/licenses/${encodeURIComponent(estado.atual)}${sufixo}`;

  function ligarAcoes() {
    $('act-copy').onclick = () => copiar(estado.atual);

    $('act-block').onclick = async () => {
      const l = estado.licencas.find((x) => x.key === estado.atual);
      if (!l) return;
      if (l.blocked) {
        await executar('POST', caminhoAtual('/unblock'), {}, 'Licença desbloqueada.');
      } else if (await confirmar('Bloquear licença', `A licença ${l.key} deixará de funcionar na próxima validação.`, 'Bloquear')) {
        await executar('POST', caminhoAtual('/block'), {}, 'Licença bloqueada.');
      }
    };

    $('act-reset-ip').onclick = async () => {
      if (await confirmar('Resetar IP', 'O IP vinculado será liberado. A próxima execução do script vincula o novo IP.', 'Resetar')) {
        await executar('POST', caminhoAtual('/reset-ip'), {}, 'IP liberado.');
      }
    };

    $('act-logs').onclick = () => {
      $('detail-dialog').close();
      $('logs-filter').value = estado.atual;
      trocarAba('logs');
    };

    $('expand-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const duracao = $('expand-duration').value.trim();
      if (!duracao) return toast('Informe a duração.', 'erro');
      if (await executar('POST', caminhoAtual('/expand'), { duration: duracao }, 'Validade atualizada.')) {
        $('expand-duration').value = '';
      }
    };

    $('ip-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const ip = $('ip-input').value.trim();
      if (!ip) return toast('Informe o IP.', 'erro');
      if (await executar('POST', caminhoAtual('/ip'), { ip }, 'IP atualizado.')) $('ip-input').value = '';
    };

    $('note-form').onsubmit = async (ev) => {
      ev.preventDefault();
      await executar('POST', caminhoAtual('/note'), { note: $('note-input').value }, 'Nota salva.');
    };

    $('act-delete').onclick = async () => {
      const key = estado.atual;
      const ok = await confirmar('Deletar licença', `A licença ${key} será removida permanentemente. Essa ação não pode ser desfeita.`, 'Deletar');
      if (ok && (await executar('DELETE', caminhoAtual(), {}, 'Licença deletada.'))) $('detail-dialog').close();
    };

    $('detail-dialog').addEventListener('close', () => {
      estado.atual = null;
      const url = new URL(location.href);
      url.searchParams.delete('license');
      history.replaceState(null, '', url);
    });
  }

  // ---------------------------------------------------------------------------
  // Gerar licença
  // ---------------------------------------------------------------------------

  function ligarGerar() {
    const dlg = $('new-dialog');
    $('new-license-btn').onclick = () => {
      $('new-form').reset();
      $('new-error').textContent = '';
      dlg.showModal();
      $('new-duration').focus();
    };

    $('new-form').onsubmit = async (ev) => {
      ev.preventDefault();
      $('new-error').textContent = '';
      const duration = $('new-duration').value.trim();
      if (!duration) {
        $('new-error').textContent = 'Informe a duração.';
        return;
      }
      try {
        const dados = await api('POST', '/licenses', { duration, note: $('new-note').value.trim() });
        dlg.close();
        await carregarLicencas();
        toast(`Licença ${dados.license.key} gerada.`);
        abrirDetalhe(dados.license.key);
      } catch (e) {
        $('new-error').textContent = e.message;
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Logs
  // ---------------------------------------------------------------------------

  const RESULTADO_OK = new Set(['ok']);

  async function carregarLogs({ acumular = false } = {}) {
    if (!acumular) estado.logsOffset = 0;
    const filtro = $('logs-filter').value.trim();
    const params = new URLSearchParams({ limit: '100', offset: String(estado.logsOffset) });
    if (filtro) params.set('license', filtro);
    try {
      const dados = await api('GET', `/logs?${params}`);
      const linhas = dados.logs.map((l) =>
        el(
          'tr',
          {},
          el('td', { 'data-label': 'Data' }, formatarData(l.created_at)),
          el('td', { 'data-label': 'Ação' }, l.action),
          el('td', { 'data-label': 'Resultado' }, el('span', { class: `badge ${RESULTADO_OK.has(l.result) ? 'ok' : 'fail'}` }, l.result)),
          el('td', { 'data-label': 'Licença', class: 'mono' }, l.license ?? '—'),
          el('td', { 'data-label': 'IP', class: 'mono' }, l.ip ?? '—'),
          el('td', { 'data-label': 'Detalhe', class: 'muted' }, l.detail ?? '')
        )
      );
      if (acumular) $('logs-body').append(...linhas);
      else $('logs-body').replaceChildren(...linhas);
      estado.logsOffset += dados.logs.length;
      $('logs-empty').classList.toggle('hidden', estado.logsOffset > 0);
      $('logs-more-wrap').classList.toggle('hidden', dados.logs.length < dados.limit);
    } catch (e) {
      toast(e.message, 'erro');
    }
  }

  // ---------------------------------------------------------------------------
  // Abas, eventos gerais e inicialização
  // ---------------------------------------------------------------------------

  function trocarAba(aba) {
    const logs = aba === 'logs';
    $('tab-licenses').setAttribute('aria-selected', String(!logs));
    $('tab-logs').setAttribute('aria-selected', String(logs));
    $('view-licenses').classList.toggle('hidden', logs);
    $('view-logs').classList.toggle('hidden', !logs);
    if (logs) carregarLogs();
  }

  function ligarGeral() {
    $('tab-licenses').onclick = () => trocarAba('licenses');
    $('tab-logs').onclick = () => trocarAba('logs');

    $('search').oninput = (ev) => {
      estado.busca = ev.target.value.trim();
      renderLicencas();
    };
    $('status-filter').onchange = (ev) => definirFiltro(ev.target.value);
    for (const b of document.querySelectorAll('.stat')) b.onclick = () => definirFiltro(b.dataset.filter);

    // Chips de duração preenchem o campo alvo.
    for (const grupo of document.querySelectorAll('.chips')) {
      grupo.addEventListener('click', (ev) => {
        const chip = ev.target.closest('.chip');
        if (chip) $(grupo.dataset.target).value = chip.dataset.value;
      });
    }

    for (const botao of document.querySelectorAll('[data-close]')) {
      botao.addEventListener('click', () => botao.closest('dialog').close());
    }

    let atraso;
    $('logs-filter').oninput = () => {
      clearTimeout(atraso);
      atraso = setTimeout(() => carregarLogs(), 300);
    };
    $('logs-refresh').onclick = () => carregarLogs();
    $('logs-more').onclick = () => carregarLogs({ acumular: true });

    $('logout-btn').onclick = async () => {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }).catch(() => {});
      location.replace('/login');
    };
  }

  async function iniciar() {
    ligarGeral();
    ligarGerar();
    ligarAcoes();
    await carregarLicencas();

    // ?license=KEY abre direto na licença.
    const alvo = new URLSearchParams(location.search).get('license');
    if (alvo) {
      const key = alvo.trim().toUpperCase();
      if (estado.licencas.some((l) => l.key === key)) abrirDetalhe(key);
      else toast(`Licença ${key} não encontrada.`, 'erro');
    }

    // Atualiza a lista a cada 30 s (o tempo restante muda).
    setInterval(() => {
      if (!document.hidden && !$('view-licenses').classList.contains('hidden')) carregarLicencas();
    }, 30_000);
  }

  iniciar();
})();
