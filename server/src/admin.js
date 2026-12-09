/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * admin.js - rotas /api/admin/* usadas pelo painel (todas exigem sessão).
 */

import express from 'express';
import { LicenseError } from './licenses.js';

/**
 * @param {object} ctx
 * @param {import('./licenses.js').LicenseService} ctx.licenses
 * @param {ReturnType<import('./webhook.js').createAudit>} ctx.audit
 * @param {ReturnType<import('./db.js').openDatabase>} ctx.repo
 * @param {(req) => string} ctx.ip
 */
export function createAdminRouter({ licenses, audit, repo, ip }) {
  const r = express.Router();

  /** Executa uma ação, trata erros de regra de negócio e registra no log. */
  const acao = (nome, fn, { tipo = 'info' } = {}) => (req, res) => {
    try {
      const { licenca, detalhe, status = 200 } = fn(req);
      if (nome) {
        audit.registrar({
          license: licenca?.key ?? null,
          ip: ip(req),
          action: nome,
          result: 'ok',
          detail: detalhe,
          webhook: {
            titulo: `🛠 Painel: ${nome}`,
            tipo,
            campos: { Licença: licenca?.key ?? '—', Detalhe: detalhe ?? '—', 'IP do admin': ip(req) },
          },
        });
      }
      res.status(status).json({ ok: true, license: licenca });
    } catch (e) {
      if (e instanceof LicenseError) {
        const status = e.code === 'licenca_inexistente' ? 404 : 400;
        return res.status(status).json({ ok: false, reason: e.code, message: e.message });
      }
      throw e;
    }
  };

  const texto = (v) => (typeof v === 'string' ? v : '');

  /** Lista todas as licenças com status calculado. */
  r.get('/licenses', (req, res) => {
    const lista = licenses.listar();
    const resumo = { total: lista.length, ativa: 0, aguardando: 0, expirada: 0, bloqueada: 0 };
    for (const l of lista) resumo[l.status]++;
    res.json({ ok: true, licenses: lista, summary: resumo, now: Date.now() });
  });

  r.get('/licenses/:key', acao(null, (req) => ({ licenca: licenses.info(req.params.key) })));

  r.post(
    '/licenses',
    acao(
      'gerar-license',
      (req) => {
        const l = licenses.gerar(texto(req.body?.duration), texto(req.body?.note) || null);
        return { licenca: l, detalhe: `validade=${l.remaining}`, status: 201 };
      },
      { tipo: 'sucesso' }
    )
  );

  r.post(
    '/licenses/:key/expand',
    acao('expand-license', (req) => {
      const l = licenses.expandir(req.params.key, texto(req.body?.duration));
      return { licenca: l, detalhe: `+${req.body?.duration} → ${l.remaining}` };
    })
  );

  r.post(
    '/licenses/:key/block',
    acao('bloquear', (req) => ({ licenca: licenses.bloquear(req.params.key), detalhe: 'licença bloqueada' }), { tipo: 'aviso' })
  );

  r.post(
    '/licenses/:key/unblock',
    acao('desbloquear', (req) => ({ licenca: licenses.desbloquear(req.params.key), detalhe: 'licença desbloqueada' }))
  );

  r.post(
    '/licenses/:key/reset-ip',
    acao('reset-ip', (req) => ({ licenca: licenses.resetarIp(req.params.key), detalhe: 'IP liberado' }))
  );

  r.post(
    '/licenses/:key/ip',
    acao('trocar-ip', (req) => {
      const l = licenses.trocarIp(req.params.key, texto(req.body?.ip));
      return { licenca: l, detalhe: `novo IP=${l.ip}` };
    })
  );

  r.post(
    '/licenses/:key/note',
    acao('editar-nota', (req) => ({ licenca: licenses.definirNota(req.params.key, texto(req.body?.note)), detalhe: 'nota alterada' }))
  );

  r.delete(
    '/licenses/:key',
    acao('del-license', (req) => ({ licenca: licenses.deletar(req.params.key), detalhe: 'licença deletada' }), { tipo: 'aviso' })
  );

  /** Logs paginados, com filtro opcional por licença. */
  r.get('/logs', (req, res) => {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 500);
    const offset = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);
    const license = typeof req.query.license === 'string' && req.query.license.trim() ? req.query.license.trim().toUpperCase() : undefined;
    res.json({ ok: true, logs: repo.listarLogs({ license, limit, offset }), limit, offset });
  });

  return r;
}
