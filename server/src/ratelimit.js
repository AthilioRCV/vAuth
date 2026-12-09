/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * ratelimit.js - limite de requisições por IP em janela fixa, em memória.
 */

/**
 * Cria um middleware de rate limit.
 * @param {object} opcoes
 * @param {number} opcoes.windowMs   tamanho da janela em ms
 * @param {number} opcoes.max        requisições permitidas por janela
 * @param {(req) => string} opcoes.chave  identifica o cliente (normalmente o IP)
 * @param {(req, res) => void} [opcoes.aoBloquear] chamado quando o limite estoura
 */
export function rateLimit({ windowMs, max, chave, aoBloquear = () => {} }) {
  /** @type {Map<string, { inicio: number, total: number }>} */
  const contadores = new Map();

  // Limpeza periódica das janelas vencidas para não acumular memória.
  const limpeza = setInterval(() => {
    const agora = Date.now();
    for (const [k, v] of contadores) if (agora - v.inicio >= windowMs) contadores.delete(k);
  }, Math.max(windowMs, 10_000));
  limpeza.unref();

  return function limitador(req, res, next) {
    const k = chave(req) ?? 'desconhecido';
    const agora = Date.now();
    let registro = contadores.get(k);
    if (!registro || agora - registro.inicio >= windowMs) {
      registro = { inicio: agora, total: 0 };
      contadores.set(k, registro);
    }
    registro.total++;

    const restante = Math.max(0, max - registro.total);
    const resetEm = Math.ceil((registro.inicio + windowMs - agora) / 1000);
    res.set({
      'RateLimit-Limit': String(max),
      'RateLimit-Remaining': String(restante),
      'RateLimit-Reset': String(resetEm),
    });

    if (registro.total > max) {
      res.set('Retry-After', String(resetEm));
      aoBloquear(req, res);
      return res.status(429).json({
        ok: false,
        reason: 'rate_limit',
        message: `Muitas requisições. Tente novamente em ${resetEm}s.`,
      });
    }
    next();
  };
}
