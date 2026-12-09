/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * auth.js - login do painel admin: sessão em cookie httpOnly assinado com a secret.
 */

import express from 'express';
import { createSessionToken, verifyPassword, verifySessionToken } from './crypto.js';
import { rateLimit } from './ratelimit.js';

export const COOKIE_SESSAO = 'vauth_session';
const DURACAO_SESSAO_MS = 12 * 60 * 60 * 1000; // 12 horas

/** Lê um cookie do cabeçalho sem dependências extras. */
function lerCookie(req, nome) {
  const cabecalho = req.headers.cookie;
  if (!cabecalho) return null;
  for (const parte of cabecalho.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) {
      try {
        return decodeURIComponent(v.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Cria o controle de sessão do painel.
 * @param {object} ctx
 * @param {object} ctx.cfg
 * @param {ReturnType<import('./webhook.js').createAudit>} ctx.audit
 * @param {(req) => string} ctx.ip
 */
export function createAuth({ cfg, audit, ip }) {
  /** Sessões encerradas com logout antes de expirar. */
  const revogadas = new Map();

  function sessaoAtual(req) {
    const dados = verifySessionToken(cfg.secret, lerCookie(req, COOKIE_SESSAO));
    if (!dados || revogadas.has(dados.sid)) return null;
    return dados;
  }

  function definirCookie(req, res, valor, maxAgeMs) {
    res.cookie(COOKIE_SESSAO, valor, {
      httpOnly: true,
      sameSite: 'strict',
      secure: req.secure,
      path: '/',
      maxAge: maxAgeMs,
    });
  }

  /**
   * Proteção contra CSRF nas rotas que alteram dados: exige JSON e, se o navegador
   * enviar Origin, ela precisa ser o próprio host. Somado ao cookie SameSite=Strict.
   */
  function protegerCsrf(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origem = req.headers.origin;
    if (origem) {
      let hostOrigem = null;
      try {
        hostOrigem = new URL(origem).host;
      } catch {
        // Origin inválida: hostOrigem continua null e a requisição é recusada abaixo.
      }
      if (hostOrigem !== req.headers.host) {
        return res.status(403).json({ ok: false, reason: 'origem_invalida', message: 'Origem da requisição não permitida.' });
      }
    }
    if (!req.is('application/json')) {
      return res.status(415).json({ ok: false, reason: 'tipo_invalido', message: 'Envie os dados como JSON.' });
    }
    next();
  }

  /** Middleware para rotas JSON do admin. */
  function exigirSessaoApi(req, res, next) {
    if (sessaoAtual(req)) return next();
    res.status(401).json({ ok: false, reason: 'nao_autenticado', message: 'Faça login no painel.' });
  }

  /** Middleware para páginas do painel: redireciona para o login. */
  function exigirSessaoPagina(req, res, next) {
    if (sessaoAtual(req)) return next();
    const destino = encodeURIComponent(req.originalUrl);
    res.redirect(302, `/login?next=${destino}`);
  }

  const limiteLogin = rateLimit({
    windowMs: 60_000,
    max: 5,
    chave: ip,
    aoBloquear: (req) => audit.registrar({ ip: ip(req), action: 'login', result: 'rate_limit' }),
  });

  const rotas = express.Router();
  rotas.use(express.json({ limit: '4kb' }));
  rotas.use(protegerCsrf);

  rotas.post('/login', limiteLogin, (req, res) => {
    const senha = req.body?.password;
    const origem = ip(req);
    if (typeof senha !== 'string' || !verifyPassword(senha, cfg.panelPasswordHash)) {
      audit.registrar({
        ip: origem,
        action: 'login',
        result: 'senha_incorreta',
        webhook: { titulo: '🔒 Tentativa de login no painel falhou', tipo: 'aviso', campos: { IP: origem } },
      });
      return res.status(401).json({ ok: false, reason: 'senha_incorreta', message: 'Senha incorreta.' });
    }
    definirCookie(req, res, createSessionToken(cfg.secret, DURACAO_SESSAO_MS), DURACAO_SESSAO_MS);
    audit.registrar({
      ip: origem,
      action: 'login',
      result: 'ok',
      webhook: { titulo: '🔓 Login no painel', tipo: 'info', campos: { IP: origem } },
    });
    res.json({ ok: true });
  });

  rotas.post('/logout', (req, res) => {
    const sessao = sessaoAtual(req);
    if (sessao) {
      revogadas.set(sessao.sid, sessao.exp);
      for (const [sid, exp] of revogadas) if (exp < Date.now()) revogadas.delete(sid);
    }
    res.clearCookie(COOKIE_SESSAO, { path: '/' });
    res.json({ ok: true });
  });

  rotas.get('/me', exigirSessaoApi, (req, res) => {
    res.json({ ok: true, expires_at: sessaoAtual(req).exp });
  });

  return { rotas, exigirSessaoApi, exigirSessaoPagina, protegerCsrf };
}
