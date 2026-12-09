/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * webhook.js - envio de logs para um webhook do Discord (opcional).
 * As mensagens entram numa fila e são enviadas em sequência, respeitando o rate limit do Discord.
 */

const CORES = {
  sucesso: 0x2ecc71,
  aviso: 0xf1c40f,
  erro: 0xe74c3c,
  info: 0x5865f2,
};

const LIMITE_FILA = 100;

/** Limita o tamanho de um texto e evita quebrar a formatação do embed. */
function limpar(valor, max = 1024) {
  const texto = String(valor ?? '—').replace(/`/g, 'ˋ');
  return texto.length > max ? texto.slice(0, max - 1) + '…' : texto;
}

/**
 * Cria o cliente do webhook. Se a URL estiver vazia, todas as chamadas são ignoradas.
 * @param {string} url
 */
export function createWebhook(url) {
  const fila = [];
  let enviando = false;

  async function processar() {
    if (enviando) return;
    enviando = true;
    try {
      while (fila.length) {
        const corpo = fila[0];
        try {
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(corpo),
            signal: AbortSignal.timeout(8000),
          });
          if (resp.status === 429) {
            const dados = await resp.json().catch(() => ({}));
            const espera = Math.ceil((Number(dados.retry_after) || 2) * 1000);
            await new Promise((r) => setTimeout(r, espera));
            continue; // tenta a mesma mensagem de novo
          }
          if (!resp.ok) console.warn(`[vAuth] Webhook respondeu HTTP ${resp.status}. Mensagem descartada.`);
        } catch (e) {
          console.warn(`[vAuth] Falha ao enviar webhook: ${e.message}`);
        }
        fila.shift();
        await new Promise((r) => setTimeout(r, 1000)); // ~60 mensagens/min no máximo
      }
    } finally {
      enviando = false;
    }
  }

  return {
    ativo: Boolean(url),

    /**
     * Envia um embed.
     * @param {object} msg
     * @param {string} msg.titulo
     * @param {'sucesso'|'aviso'|'erro'|'info'} [msg.tipo]
     * @param {Record<string, unknown>} [msg.campos]
     */
    enviar({ titulo, tipo = 'info', campos = {} }) {
      if (!url) return;
      if (fila.length >= LIMITE_FILA) {
        console.warn('[vAuth] Fila do webhook cheia. Mensagem descartada.');
        return;
      }
      fila.push({
        username: 'vAuth',
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: limpar(titulo, 256),
            color: CORES[tipo] ?? CORES.info,
            fields: Object.entries(campos)
              .filter(([, v]) => v !== undefined)
              .slice(0, 25)
              .map(([nome, valor]) => ({ name: limpar(nome, 256), value: '`' + limpar(valor, 1000) + '`', inline: true })),
            footer: { text: 'vAuth • Lucao (AthilioDev)' },
            timestamp: new Date().toISOString(),
          },
        ],
      });
      processar();
    },
  };
}

/**
 * Cria o registrador central: grava na tabela de logs e, se configurado, envia ao webhook.
 * @param {object} ctx
 * @param {ReturnType<import('./db.js').openDatabase>} ctx.repo
 * @param {ReturnType<typeof createWebhook>} ctx.webhook
 */
export function createAudit({ repo, webhook }) {
  /**
   * @param {object} ev
   * @param {string|null} [ev.license]
   * @param {string|null} [ev.ip]
   * @param {string} ev.action   ex.: validate, gerar, deletar, bloquear, login
   * @param {string} ev.result   ex.: ok, licenca_expirada, ip_divergente
   * @param {string} [ev.detail]
   * @param {object} [ev.webhook] embed opcional ({ titulo, tipo, campos }); omitido = não envia
   */
  function registrar({ license = null, ip = null, action, result, detail, webhook: embed }) {
    try {
      repo.inserirLog({ license, ip, action, result, detail, createdAt: Date.now() });
    } catch (e) {
      console.warn(`[vAuth] Falha ao gravar log: ${e.message}`);
    }
    if (embed) webhook.enviar(embed);
  }

  /** Registra uma validação vinda da API, com o embed adequado a cada caso. */
  function validacao(ev) {
    const campos = { Licença: ev.key ?? '—', IP: ev.ip, Resource: ev.resource ?? '—' };
    let embed;
    if (ev.ipDivergente) {
      embed = { titulo: '⚠ Tentativa com IP diferente do vinculado', tipo: 'erro', campos: { ...campos, 'IP vinculado': ev.ipEsperado } };
    } else if (ev.ipVinculado) {
      embed = { titulo: '🔗 IP vinculado na primeira execução', tipo: 'info', campos };
    } else if (ev.ok) {
      embed = { titulo: '✅ Licença validada', tipo: 'sucesso', campos };
    } else {
      embed = { titulo: '⛔ Validação recusada', tipo: 'aviso', campos: { ...campos, Motivo: ev.reason } };
    }

    registrar({
      license: ev.key,
      ip: ev.ip,
      action: 'validate',
      result: ev.reason,
      detail: [ev.resource && `resource=${ev.resource}`, ev.ipVinculado && 'ip_vinculado', ev.ipDivergente && `esperado=${ev.ipEsperado}`]
        .filter(Boolean)
        .join(' ') || undefined,
      webhook: embed,
    });
  }

  return { registrar, validacao };
}
