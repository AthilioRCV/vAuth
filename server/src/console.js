/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * console.js - comandos administrativos no terminal do servidor (/help, /gerar-license...).
 */

import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { styleText } from 'node:util';
import { LicenseError } from './licenses.js';
import { formatDate } from './duration.js';

const c = {
  ok: (t) => styleText('green', t),
  erro: (t) => styleText('red', t),
  aviso: (t) => styleText('yellow', t),
  info: (t) => styleText('cyan', t),
  fraco: (t) => styleText('gray', t),
  forte: (t) => styleText('bold', t),
  key: (t) => styleText(['bold', 'magenta'], t),
};

const COR_STATUS = {
  ativa: (t) => styleText('green', t),
  aguardando: (t) => styleText('cyan', t),
  expirada: (t) => styleText('yellow', t),
  bloqueada: (t) => styleText('red', t),
};

const NOME_STATUS = {
  ativa: 'Ativa',
  aguardando: 'Aguardando 1º uso',
  expirada: 'Expirada',
  bloqueada: 'Bloqueada',
};

const COMANDOS = [
  ['/help', 'Lista os comandos disponíveis'],
  ['/gerar-license <duração> [nota]', 'Gera uma licença (ex.: 30d, 12h, 2w, perm)'],
  ['/del-license <key>', 'Deleta uma licença'],
  ['/expand-license <key> <duração>', 'Soma tempo à validade (ou "perm")'],
  ['/gerenciar-license <key>', 'Abre o painel web nessa licença'],
  ['/listar-licenses', 'Lista todas as licenças'],
  ['/info-license <key>', 'Mostra os detalhes de uma licença'],
  ['/bloquear <key>', 'Bloqueia uma licença'],
  ['/desbloquear <key>', 'Desbloqueia uma licença'],
  ['/reset-ip <key>', 'Libera o IP; a próxima execução vincula o novo'],
  ['/trocar-ip <key> <ip>', 'Define manualmente o IP vinculado'],
  ['/sair', 'Encerra o servidor'],
];

const statusFormatado = (s) => (COR_STATUS[s] ?? ((t) => t))(NOME_STATUS[s] ?? s);

/** Abre uma URL no navegador padrão do sistema. */
function abrirNavegador(url) {
  const [cmd, args] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '""', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  try {
    const filho = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsVerbatimArguments: process.platform === 'win32' });
    filho.on('error', () => {});
    filho.unref();
  } catch {
    // Sem navegador disponível (ex.: VPS sem interface gráfica): o link é mostrado mesmo assim.
  }
}

/**
 * Inicia o console interativo.
 * @param {object} ctx
 * @param {object} ctx.cfg
 * @param {import('./licenses.js').LicenseService} ctx.licenses
 * @param {ReturnType<import('./webhook.js').createAudit>} ctx.audit
 * @param {() => void} ctx.encerrar
 */
export function startConsole({ cfg, licenses, audit, encerrar }) {
  const urlPainelLocal = `http://127.0.0.1:${cfg.port}/panel`;

  /** Registra uma ação administrativa feita pelo console. */
  function registrarAcao(acao, key, detalhe, tipo = 'info') {
    audit.registrar({
      license: key,
      ip: 'console',
      action: acao,
      result: 'ok',
      detail: detalhe,
      webhook: { titulo: `🛠 Console: ${acao}`, tipo, campos: { Licença: key, Detalhe: detalhe } },
    });
  }

  function mostrarLicenca(l) {
    const linha = (rotulo, valor) => console.log(`  ${c.fraco(rotulo.padEnd(20))} ${valor}`);
    console.log();
    linha('Key', c.key(l.key));
    linha('Status', statusFormatado(l.status));
    linha('Validade', l.expires_at == null ? c.info('Permanente') : formatDate(l.expires_at));
    linha('Tempo restante', l.remaining);
    linha('IP vinculado', l.ip ?? c.fraco('— (vincula na 1ª execução)'));
    linha('Criada em', formatDate(l.created_at));
    linha('Último uso', formatDate(l.last_seen_at));
    linha('Última tentativa IP', l.last_ip_attempt ?? '—');
    linha('Nota', l.note ?? '—');
    console.log();
  }

  function listar() {
    const lista = licenses.listar();
    if (!lista.length) {
      console.log(c.aviso('  Nenhuma licença cadastrada. Use /gerar-license <duração>.'));
      return;
    }
    const col = { key: 21, status: 18, restante: 14, ip: 40 };
    console.log();
    console.log(
      c.forte(
        `  ${'KEY'.padEnd(col.key)} ${'STATUS'.padEnd(col.status)} ${'RESTANTE'.padEnd(col.restante)} ${'IP'.padEnd(16)} NOTA`
      )
    );
    for (const l of lista) {
      const status = (NOME_STATUS[l.status] ?? l.status).padEnd(col.status);
      console.log(
        `  ${c.key(l.key.padEnd(col.key))} ${(COR_STATUS[l.status] ?? ((t) => t))(status)} ${l.remaining.padEnd(col.restante)} ${(l.ip ?? '—').padEnd(16)} ${c.fraco(l.note ?? '')}`
      );
    }
    console.log(c.fraco(`\n  Total: ${lista.length} licença(s)\n`));
  }

  /** Tabela de comandos: nome → handler(args, resto). */
  const handlers = {
    help() {
      console.log();
      console.log(c.forte('  Comandos disponíveis'));
      for (const [cmd, desc] of COMANDOS) console.log(`  ${c.info(cmd.padEnd(34))} ${c.fraco(desc)}`);
      console.log();
    },

    'gerar-license'([duracao], resto) {
      if (!duracao) return uso('/gerar-license <duração> [nota]');
      const nota = resto.slice(duracao.length).trim() || null;
      const l = licenses.gerar(duracao, nota);
      registrarAcao('gerar-license', l.key, `validade=${l.remaining}${nota ? ` nota=${nota}` : ''}`, 'sucesso');
      console.log(`\n  ${c.ok('✔ Licença gerada:')} ${c.key(l.key)}`);
      console.log(`  ${c.fraco('Validade:')} ${l.expires_at == null ? 'Permanente' : `${l.remaining} (até ${formatDate(l.expires_at)})`}`);
      if (nota) console.log(`  ${c.fraco('Nota:')} ${nota}`);
      console.log(c.fraco('  O IP será vinculado automaticamente na primeira execução.\n'));
    },

    'del-license'([key]) {
      if (!key) return uso('/del-license <key>');
      const l = licenses.deletar(key);
      registrarAcao('del-license', l.key, 'licença deletada', 'aviso');
      console.log(c.ok(`  ✔ Licença ${l.key} deletada.`));
    },

    'expand-license'([key, duracao]) {
      if (!key || !duracao) return uso('/expand-license <key> <duração>');
      const l = licenses.expandir(key, duracao);
      registrarAcao('expand-license', l.key, `+${duracao} → ${l.remaining}`);
      console.log(c.ok(`  ✔ Validade atualizada. Tempo restante: ${l.remaining}`) + c.fraco(l.expires_at ? ` (até ${formatDate(l.expires_at)})` : ''));
    },

    'gerenciar-license'([key]) {
      if (!key) return uso('/gerenciar-license <key>');
      const l = licenses.info(key);
      const url = `${urlPainelLocal}?license=${encodeURIComponent(l.key)}`;
      abrirNavegador(url);
      console.log(`  ${c.ok('✔ Abrindo o painel:')} ${c.info(url)}`);
      console.log(c.fraco(`  Acesso remoto: ${cfg.apiUrl}/panel?license=${encodeURIComponent(l.key)}`));
    },

    'listar-licenses': listar,

    'info-license'([key]) {
      if (!key) return uso('/info-license <key>');
      mostrarLicenca(licenses.info(key));
    },

    bloquear([key]) {
      if (!key) return uso('/bloquear <key>');
      const l = licenses.bloquear(key);
      registrarAcao('bloquear', l.key, 'licença bloqueada', 'aviso');
      console.log(c.ok(`  ✔ Licença ${l.key} bloqueada.`));
    },

    desbloquear([key]) {
      if (!key) return uso('/desbloquear <key>');
      const l = licenses.desbloquear(key);
      registrarAcao('desbloquear', l.key, 'licença desbloqueada');
      console.log(c.ok(`  ✔ Licença ${l.key} desbloqueada.`));
    },

    'reset-ip'([key]) {
      if (!key) return uso('/reset-ip <key>');
      const l = licenses.resetarIp(key);
      registrarAcao('reset-ip', l.key, 'IP liberado');
      console.log(c.ok(`  ✔ IP da licença ${l.key} liberado. A próxima execução vincula o novo IP.`));
    },

    'trocar-ip'([key, ip]) {
      if (!key || !ip) return uso('/trocar-ip <key> <ip>');
      const l = licenses.trocarIp(key, ip);
      registrarAcao('trocar-ip', l.key, `novo IP=${l.ip}`);
      console.log(c.ok(`  ✔ IP da licença ${l.key} alterado para ${l.ip}.`));
    },

    sair() {
      console.log(c.fraco('  Encerrando o servidor...'));
      encerrar();
    },
  };

  function uso(sintaxe) {
    console.log(c.aviso(`  Uso: ${sintaxe}`));
  }

  function executar(linha) {
    const texto = linha.trim();
    if (!texto) return;
    const semBarra = texto.replace(/^\//, '');
    const [nome, ...args] = semBarra.split(/\s+/);
    const handler = handlers[nome.toLowerCase()];
    if (!handler) {
      console.log(c.erro(`  Comando desconhecido: ${nome}. Digite /help para ver os comandos.`));
      return;
    }
    const resto = semBarra.slice(nome.length).trim();
    try {
      handler(args, resto);
    } catch (e) {
      if (e instanceof LicenseError) console.log(c.erro(`  ✖ ${e.message}`));
      else console.log(c.erro(`  ✖ Erro inesperado: ${e.message}`));
    }
  }

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: styleText('magenta', 'vauth> '),
    terminal: process.stdin.isTTY,
    completer: (linha) => {
      const nomes = Object.keys(handlers).map((n) => `/${n}`);
      const achados = nomes.filter((n) => n.startsWith(linha));
      return [achados.length ? achados : nomes, linha];
    },
  });

  console.log(c.fraco('  Digite /help para ver os comandos.\n'));
  rl.prompt();
  rl.on('line', (linha) => {
    executar(linha);
    rl.prompt();
  });
  // Ctrl+C no terminal encerra o servidor. Sem terminal (serviço/pm2), o servidor continua rodando.
  rl.on('SIGINT', () => handlers.sair());
  rl.on('close', () => {
    if (process.stdin.isTTY) handlers.sair();
  });

  return { executar, fechar: () => rl.close() };
}
