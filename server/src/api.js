/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * api.js - rotas HTTP do servidor de licenças.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import { signValidateResponse } from './crypto.js';
import { MOTIVOS, normalizeIp } from './licenses.js';
import { rateLimit } from './ratelimit.js';
import { createAuth } from './auth.js';
import { createAdminRouter } from './admin.js';
import { PANEL_DIR } from './config.js';

const NONCE_REGEX = /^[A-Za-z0-9_-]{16,128}$/;
const RESOURCE_REGEX = /^[A-Za-z0-9_.-]{1,64}$/;

/** Unix timestamp em segundos. */
const agoraSegundos = () => Math.floor(Date.now() / 1000);

/**
 * IP de origem da requisição.
 * X-Forwarded-For só é considerado quando trustProxy está ativo no config.json
 * (use apenas se a API estiver atrás de um proxy reverso confiável, como Nginx ou Cloudflare).
 */
export function clientIp(req, trustProxy) {
  if (trustProxy) {
    const encaminhado = req.headers['x-forwarded-for'];
    if (typeof encaminhado === 'string' && encaminhado.trim()) {
      return normalizeIp(encaminhado.split(',')[0]);
    }
  }
  return normalizeIp(req.socket.remoteAddress);
}

/**
 * Cria o app Express.
 * @param {object} ctx
 * @param {object} ctx.cfg              config carregado do data/config.json
 * @param {import('./licenses.js').LicenseService} ctx.licenses
 * @param {ReturnType<import('./webhook.js').createAudit>} ctx.audit
 */
export function createApp({ cfg, licenses, audit }) {
  const app = express();
  app.disable('x-powered-by');

  // Cabeçalhos de segurança básicos em todas as respostas.
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });

  app.locals.ip = (req) => clientIp(req, cfg.trustProxy);

  const api = express.Router();
  api.use(express.json({ limit: '4kb' }));

  /** Verificação simples de disponibilidade. */
  api.get('/health', (req, res) => {
    res.json({ ok: true, service: 'vauth', ts: agoraSegundos() });
  });

  /**
   * POST /api/validate
   * Corpo: { license, nonce, resource }
   * Resposta: { ok, reason, message, expires_at, nonce, ts, sig }
   * sig = HMAC-SHA256(secret, "nonce|ok|expires_at|ts") em hexadecimal.
   */
  const limiteValidacao = rateLimit({
    windowMs: cfg.rateLimit.windowMs,
    max: cfg.rateLimit.max,
    chave: (req) => app.locals.ip(req),
    aoBloquear: (req) =>
      audit.registrar({ ip: app.locals.ip(req), action: 'rate_limit', result: 'bloqueado', detail: '/api/validate' }),
  });

  api.post('/validate', limiteValidacao, (req, res) => {
    const { license, nonce, resource } = req.body ?? {};
    const ip = app.locals.ip(req);

    if (typeof nonce !== 'string' || !NONCE_REGEX.test(nonce)) {
      return res.status(400).json({ ok: false, reason: 'requisicao_invalida', message: 'Nonce ausente ou inválido.' });
    }
    if (typeof license !== 'string' || license.length > 64) {
      return res.status(400).json({ ok: false, reason: 'requisicao_invalida', message: 'Campo "license" ausente ou inválido.' });
    }
    const nomeResource = typeof resource === 'string' && RESOURCE_REGEX.test(resource) ? resource : null;

    const resultado = licenses.validar(license, ip);
    const ts = agoraSegundos();
    const expiresAt = resultado.expiresAt == null ? null : Math.floor(resultado.expiresAt / 1000);
    const sig = signValidateResponse(cfg.secret, { nonce, ok: resultado.ok, expiresAt, ts });

    audit.validacao({ ...resultado, ip, resource: nomeResource });

    res.json({
      ok: resultado.ok,
      reason: resultado.reason,
      message: MOTIVOS[resultado.reason] ?? resultado.reason,
      expires_at: expiresAt,
      nonce,
      ts,
      sig,
    });
  });

  app.use('/api', api);

  // Painel admin: login, sessão e páginas protegidas.
  const auth = createAuth({ cfg, audit, ip: app.locals.ip });
  app.use('/api/admin', auth.rotas);
  app.use(
    '/api/admin',
    auth.exigirSessaoApi,
    auth.protegerCsrf,
    createAdminRouter({ licenses, audit, repo: licenses.repo, ip: app.locals.ip })
  );

  // CSP restritiva: o painel só carrega scripts e estilos do próprio servidor.
  const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

  app.use('/assets', express.static(join(PANEL_DIR, 'assets'), { index: false, maxAge: '1h' }));

  const enviarPagina = (arquivo) => (req, res) => {
    const caminho = join(PANEL_DIR, arquivo);
    if (!existsSync(caminho)) return res.status(404).type('text').send('Painel não encontrado na pasta server/panel.');
    res.set({ 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP }).sendFile(caminho);
  };
  app.get('/', (req, res) => res.redirect(302, '/panel'));
  app.get('/login', enviarPagina('login.html'));
  app.get('/panel', auth.exigirSessaoPagina, enviarPagina('index.html'));

  // Rotas inexistentes da API respondem em JSON.
  app.use('/api', (req, res) => res.status(404).json({ ok: false, reason: 'nao_encontrado', message: 'Rota não encontrada.' }));

  // JSON malformado ou corpo grande demais.
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
      return res.status(400).json({ ok: false, reason: 'requisicao_invalida', message: 'Corpo da requisição inválido.' });
    }
    console.error('[vAuth] Erro inesperado na API:', err);
    res.status(500).json({ ok: false, reason: 'erro_interno', message: 'Erro interno do servidor.' });
  });

  return app;
}
