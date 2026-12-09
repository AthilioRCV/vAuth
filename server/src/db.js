/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * db.js - camada de banco usando node:sqlite (nativo do Node 22.13+, sem dependência nativa).
 * Todas as datas são guardadas em milissegundos desde a época (Unix ms).
 */

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS licenses (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    key             TEXT    NOT NULL UNIQUE,
    ip              TEXT,
    created_at      INTEGER NOT NULL,
    expires_at      INTEGER,
    blocked         INTEGER NOT NULL DEFAULT 0 CHECK (blocked IN (0, 1)),
    note            TEXT,
    last_seen_at    INTEGER,
    last_ip_attempt TEXT
  );

  CREATE TABLE IF NOT EXISTS logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    license    TEXT,
    ip         TEXT,
    action     TEXT    NOT NULL,
    result     TEXT    NOT NULL,
    detail     TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_logs_created_at ON logs (created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_logs_license    ON logs (license);
`;

/**
 * Abre (ou cria) o banco e aplica o schema.
 * @param {string} arquivo caminho do arquivo .db
 */
export function openDatabase(arquivo) {
  mkdirSync(dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  return new Repositorio(db);
}

/** Acesso às tabelas, com statements preparados uma única vez. */
class Repositorio {
  /** @param {DatabaseSync} db */
  constructor(db) {
    this.db = db;
    this.stmt = {
      inserir: db.prepare(
        `INSERT INTO licenses (key, ip, created_at, expires_at, blocked, note)
         VALUES (?, NULL, ?, ?, 0, ?)`
      ),
      porKey: db.prepare('SELECT * FROM licenses WHERE key = ?'),
      todas: db.prepare('SELECT * FROM licenses ORDER BY created_at DESC'),
      deletar: db.prepare('DELETE FROM licenses WHERE key = ?'),
      setExpira: db.prepare('UPDATE licenses SET expires_at = ? WHERE key = ?'),
      setBloqueio: db.prepare('UPDATE licenses SET blocked = ? WHERE key = ?'),
      setIp: db.prepare('UPDATE licenses SET ip = ? WHERE key = ?'),
      setNota: db.prepare('UPDATE licenses SET note = ? WHERE key = ?'),
      vincularIp: db.prepare('UPDATE licenses SET ip = ? WHERE key = ? AND ip IS NULL'),
      registrarUso: db.prepare('UPDATE licenses SET last_seen_at = ? WHERE key = ?'),
      registrarTentativa: db.prepare('UPDATE licenses SET last_ip_attempt = ? WHERE key = ?'),
      inserirLog: db.prepare(
        `INSERT INTO logs (license, ip, action, result, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ),
      logs: db.prepare('SELECT * FROM logs ORDER BY id DESC LIMIT ? OFFSET ?'),
      logsPorLicenca: db.prepare('SELECT * FROM logs WHERE license = ? ORDER BY id DESC LIMIT ? OFFSET ?'),
      limparLogs: db.prepare('DELETE FROM logs WHERE created_at < ?'),
    };
  }

  criarLicenca({ key, createdAt, expiresAt, note }) {
    this.stmt.inserir.run(key, createdAt, expiresAt, note ?? null);
    return this.buscarLicenca(key);
  }

  buscarLicenca(key) {
    return this.stmt.porKey.get(key) ?? null;
  }

  listarLicencas() {
    return this.stmt.todas.all();
  }

  deletarLicenca(key) {
    return this.stmt.deletar.run(key).changes > 0;
  }

  definirExpiracao(key, expiresAt) {
    return this.stmt.setExpira.run(expiresAt, key).changes > 0;
  }

  definirBloqueio(key, bloqueada) {
    return this.stmt.setBloqueio.run(bloqueada ? 1 : 0, key).changes > 0;
  }

  definirIp(key, ip) {
    return this.stmt.setIp.run(ip, key).changes > 0;
  }

  definirNota(key, nota) {
    return this.stmt.setNota.run(nota, key).changes > 0;
  }

  /** Vincula o IP somente se ainda estiver vazio (evita corrida entre duas requisições). */
  vincularIpSeVazio(key, ip) {
    return this.stmt.vincularIp.run(ip, key).changes > 0;
  }

  registrarUso(key, quando) {
    this.stmt.registrarUso.run(quando, key);
  }

  registrarTentativaIp(key, ip) {
    this.stmt.registrarTentativa.run(ip, key);
  }

  inserirLog({ license, ip, action, result, detail, createdAt }) {
    this.stmt.inserirLog.run(license ?? null, ip ?? null, action, result, detail ?? null, createdAt);
  }

  listarLogs({ license, limit = 100, offset = 0 } = {}) {
    return license
      ? this.stmt.logsPorLicenca.all(license, limit, offset)
      : this.stmt.logs.all(limit, offset);
  }

  /** Remove logs mais antigos que a data informada (ms). */
  limparLogsAntigos(antesDe) {
    return this.stmt.limparLogs.run(antesDe).changes;
  }

  fechar() {
    this.db.close();
  }
}
