/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * setup.js - assistente da primeira execução.
 * Uso: npm run setup   (ou: node src/setup.js --force para reconfigurar sem perguntar)
 */

import { createInterface } from 'node:readline';
import { styleText } from 'node:util';
import { pathToFileURL } from 'node:url';
import { CONFIG_PATH, configExists, loadConfig, resolveResourcePath, saveConfig, writeResourceConfig } from './config.js';
import { generateSecret, hashPassword } from './crypto.js';

/** Leitor de linhas que funciona tanto no terminal quanto com entrada redirecionada. */
function criarLeitor() {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  const fila = [];
  const esperando = [];
  let fechado = false;
  let mudo = false;

  rl.on('line', (linha) => (esperando.length ? esperando.shift()(linha) : fila.push(linha)));
  rl.on('close', () => {
    fechado = true;
    while (esperando.length) esperando.shift()(null);
  });

  // Esconde o que é digitado nas perguntas de senha.
  const escreverOriginal = rl._writeToOutput?.bind(rl);
  if (escreverOriginal) {
    rl._writeToOutput = (texto) => {
      if (!mudo) return escreverOriginal(texto);
      if (texto.includes('\n') || texto.includes('\r')) escreverOriginal('\n');
    };
  }

  const proximaLinha = () =>
    fila.length ? Promise.resolve(fila.shift()) : fechado ? Promise.resolve(null) : new Promise((r) => esperando.push(r));

  return {
    async perguntar(texto, { padrao = '', oculto = false } = {}) {
      const sufixo = padrao ? styleText('gray', ` [${padrao}]`) : '';
      process.stdout.write(`${styleText('cyan', '?')} ${texto}${sufixo}: `);
      mudo = oculto && process.stdin.isTTY;
      const linha = await proximaLinha();
      mudo = false;
      if (oculto && process.stdin.isTTY) process.stdout.write('\n');
      if (linha === null) throw new Error('Entrada encerrada antes de concluir o setup.');
      return linha.trim() || padrao;
    },
    fechar: () => rl.close(),
  };
}

const ok = (t) => console.log(`${styleText('green', '✔')} ${t}`);
const aviso = (t) => console.log(`${styleText('yellow', '!')} ${t}`);
const erro = (t) => console.log(`${styleText('red', '✖')} ${t}`);

function validarUrl(valor) {
  try {
    const url = new URL(valor);
    return ['http:', 'https:'].includes(url.protocol) ? valor.replace(/\/+$/, '') : null;
  } catch {
    return null;
  }
}

export async function runSetup({ force = false } = {}) {
  console.log();
  console.log(styleText(['bold', 'magenta'], '  vAuth — Assistente de configuração'));
  console.log(styleText('gray', '  Desenvolvido por Lucao (AthilioDev)'));
  console.log();

  const leitor = criarLeitor();
  try {
    if (configExists() && !force) {
      const resp = await leitor.perguntar(`Já existe uma configuração em ${CONFIG_PATH}. Sobrescrever? (s/N)`, { padrao: 'n' });
      if (!/^s(im)?$/i.test(resp)) {
        aviso('Setup cancelado. Nada foi alterado.');
        return null;
      }
    }

    // Porta
    let port;
    for (;;) {
      port = Number(await leitor.perguntar('Porta da API', { padrao: '4000' }));
      if (Number.isInteger(port) && port > 0 && port < 65536) break;
      erro('Porta inválida. Use um número entre 1 e 65535.');
    }

    // Senha do painel
    let senha;
    for (;;) {
      senha = await leitor.perguntar('Senha do painel admin (mínimo 8 caracteres)', { oculto: true });
      if (senha.length < 8) {
        erro('A senha precisa ter pelo menos 8 caracteres.');
        continue;
      }
      const confirmacao = await leitor.perguntar('Confirme a senha', { oculto: true });
      if (confirmacao === senha) break;
      erro('As senhas não conferem. Tente novamente.');
    }

    // URL pública
    let apiUrl;
    for (;;) {
      const resp = await leitor.perguntar('URL pública da API (ex.: http://IP-DA-VPS:' + port + ')', {
        padrao: `http://127.0.0.1:${port}`,
      });
      apiUrl = validarUrl(resp);
      if (apiUrl) break;
      erro('URL inválida. Ela deve começar com http:// ou https://');
    }

    // Webhook (opcional)
    let webhookUrl = '';
    for (;;) {
      const resp = await leitor.perguntar('Webhook do Discord para logs (opcional, Enter para pular)');
      if (!resp) break;
      if (/^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(resp)) {
        webhookUrl = resp;
        break;
      }
      erro('Webhook inválido. Formato esperado: https://discord.com/api/webhooks/ID/TOKEN');
    }

    // Pasta do resource
    const resourcePath = await leitor.perguntar('Caminho da pasta do resource', { padrao: '../resource' });

    const cfg = {
      port,
      host: '0.0.0.0',
      apiUrl,
      secret: generateSecret(32),
      panelPasswordHash: hashPassword(senha),
      webhookUrl,
      resourcePath,
      trustProxy: false,
      checkInterval: 5,
      rateLimit: { windowMs: 60_000, max: 20 },
      logRetentionDays: 30,
      createdAt: new Date().toISOString(),
    };

    saveConfig(cfg);
    console.log();
    ok(`Configuração salva em ${CONFIG_PATH}`);

    try {
      const arquivo = writeResourceConfig(cfg);
      ok(`config.lua gerado em ${arquivo}`);
      console.log();
      console.log(styleText(['bold', 'green'], '  Servidor e script vinculados ✔'));
    } catch (e) {
      aviso(e.message);
      aviso(`O config.lua não foi gerado. Confira a pasta (${resolveResourcePath(resourcePath)}) e rode o setup de novo.`);
    }
    console.log();
    return cfg;
  } finally {
    leitor.fechar();
  }
}

/** Reescreve só o config.lua a partir do config.json atual (usado pelo console). */
export function relinkResource() {
  return writeResourceConfig(loadConfig());
}

// Execução direta: node src/setup.js [--force]
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runSetup({ force: process.argv.includes('--force') }).catch((e) => {
    erro(e.message);
    process.exitCode = 1;
  });
}
