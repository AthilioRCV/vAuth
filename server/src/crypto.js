/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * crypto.js - geração de keys, HMAC-SHA256, hash de senha (scrypt) e tokens de sessão.
 */

import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';

/** Alfabeto sem caracteres ambíguos (sem 0/O, 1/I/L). */
const ALFABETO_KEY = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const KEY_REGEX = /^VAUTH(-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}){3}$/;

/** Gera uma key no formato VAUTH-XXXX-XXXX-XXXX usando um RNG criptográfico. */
export function generateKey() {
  const bloco = () => Array.from({ length: 4 }, () => ALFABETO_KEY[randomInt(ALFABETO_KEY.length)]).join('');
  return `VAUTH-${bloco()}-${bloco()}-${bloco()}`;
}

/** Normaliza uma key digitada pelo usuário (maiúsculas, sem espaços). */
export function normalizeKey(key) {
  return typeof key === 'string' ? key.trim().toUpperCase() : '';
}

/** Gera uma secret aleatória (padrão 32 bytes) em hexadecimal. */
export function generateSecret(bytes = 32) {
  return randomBytes(bytes).toString('hex');
}

/** HMAC-SHA256 em hexadecimal. */
export function hmacHex(secret, mensagem) {
  return createHmac('sha256', secret).update(mensagem, 'utf8').digest('hex');
}

/** Comparação em tempo constante entre duas strings. */
export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Monta a mensagem canônica assinada na resposta de /api/validate:
 *   nonce|ok|expires_at|ts
 * - ok: "true" ou "false"
 * - expires_at: inteiro (Unix, segundos) ou "null" quando permanente / desconhecido
 * - ts: inteiro (Unix, segundos)
 */
export function canonicalValidateMessage({ nonce, ok, expiresAt, ts }) {
  const expira = expiresAt == null ? 'null' : String(Math.trunc(expiresAt));
  return `${nonce}|${ok ? 'true' : 'false'}|${expira}|${Math.trunc(ts)}`;
}

/** Assina a resposta de validação. */
export function signValidateResponse(secret, dados) {
  return hmacHex(secret, canonicalValidateMessage(dados));
}

// ---------------------------------------------------------------------------
// Senha do painel (scrypt)
// ---------------------------------------------------------------------------

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

/** Gera o hash da senha no formato scrypt$N$r$p$salt$hash. */
export function hashPassword(senha) {
  const salt = randomBytes(16);
  const hash = scryptSync(senha, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('hex'), hash.toString('hex')].join('$');
}

/** Verifica a senha contra o hash salvo. */
export function verifyPassword(senha, armazenado) {
  if (typeof senha !== 'string' || typeof armazenado !== 'string') return false;
  const [algo, N, r, p, saltHex, hashHex] = armazenado.split('$');
  if (algo !== 'scrypt' || !saltHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, 'hex');
  const calculado = scryptSync(senha, Buffer.from(saltHex, 'hex'), esperado.length, {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(esperado, calculado);
}

// ---------------------------------------------------------------------------
// Tokens de sessão do painel (payload.assinatura, assinados com a secret)
// ---------------------------------------------------------------------------

/** Cria um token de sessão assinado, válido por `duracaoMs`. */
export function createSessionToken(secret, duracaoMs) {
  const payload = Buffer.from(
    JSON.stringify({ exp: Date.now() + duracaoMs, sid: randomBytes(12).toString('hex') })
  ).toString('base64url');
  return `${payload}.${hmacHex(`session:${secret}`, payload)}`;
}

/** Valida um token de sessão. Retorna o payload ou null. */
export function verifySessionToken(secret, token) {
  if (typeof token !== 'string') return null;
  const [payload, assinatura] = token.split('.');
  if (!payload || !assinatura) return null;
  if (!safeEqual(assinatura, hmacHex(`session:${secret}`, payload))) return null;
  try {
    const dados = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof dados.exp !== 'number' || dados.exp < Date.now()) return null;
    return dados;
  } catch {
    return null;
  }
}
