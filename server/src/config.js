/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * config.js - caminhos, leitura/gravação do data/config.json e geração do resource/config.lua.
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = join(SERVER_ROOT, 'data');
export const CONFIG_PATH = join(DATA_DIR, 'config.json');
export const DB_PATH = join(DATA_DIR, 'vauth.db');
export const PANEL_DIR = join(SERVER_ROOT, 'panel');

/** Valores padrão aplicados a configs antigas ou incompletas. */
const PADRAO = {
  port: 4000,
  host: '0.0.0.0',
  trustProxy: false,
  checkInterval: 5,
  rateLimit: { windowMs: 60_000, max: 20 },
  logRetentionDays: 30,
  webhookUrl: '',
};

export function configExists() {
  return existsSync(CONFIG_PATH);
}

/** Lê o config.json e valida os campos obrigatórios. */
export function loadConfig() {
  if (!configExists()) {
    throw new Error(`Configuração não encontrada em ${CONFIG_PATH}. Rode o setup: npm run setup`);
  }
  const bruto = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  const cfg = { ...PADRAO, ...bruto, rateLimit: { ...PADRAO.rateLimit, ...(bruto.rateLimit ?? {}) } };

  for (const campo of ['secret', 'panelPasswordHash', 'apiUrl']) {
    if (!cfg[campo]) throw new Error(`Campo "${campo}" ausente em ${CONFIG_PATH}. Rode o setup novamente.`);
  }
  if (!/^[0-9a-f]{64}$/i.test(cfg.secret)) throw new Error('A "secret" do config.json deve ter 64 caracteres hexadecimais.');
  return cfg;
}

export function saveConfig(cfg) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
}

/** Resolve o caminho da pasta do resource (relativo à pasta server/). */
export function resolveResourcePath(caminho) {
  return resolve(SERVER_ROOT, caminho || '../resource');
}

/** Escapa um texto para uma string Lua entre aspas duplas. */
function luaString(valor) {
  return '"' + String(valor).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n') + '"';
}

/**
 * Escreve o resource/config.lua com a URL da API, a secret e o intervalo de checagem.
 * @returns {string} caminho do arquivo escrito
 */
export function writeResourceConfig(cfg) {
  const pasta = resolveResourcePath(cfg.resourcePath);
  if (!existsSync(pasta) || !statSync(pasta).isDirectory()) {
    throw new Error(`Pasta do resource não encontrada: ${pasta}`);
  }
  const arquivo = join(pasta, 'config.lua');
  const conteudo = `--[[
    vAuth - Configuração do resource
    Desenvolvido por Lucao (AthilioDev)

    ARQUIVO GERADO AUTOMATICAMENTE pelo setup do servidor de licenças.
    Não compartilhe a Secret: ela é usada para conferir as respostas da API.
]]

Config = {}

-- Endereço público do servidor de licenças (sem barra no final)
Config.ApiUrl = ${luaString(cfg.apiUrl)}

-- Chave compartilhada para verificar a assinatura HMAC das respostas
Config.Secret = ${luaString(cfg.secret)}

-- Intervalo de revalidação, em minutos
Config.CheckInterval = ${Number(cfg.checkInterval) || 5}

-- Falhas de conexão seguidas toleradas antes de derrubar o resource
Config.MaxFailures = 3
`;
  writeFileSync(arquivo, conteudo, 'utf8');
  return arquivo;
}
