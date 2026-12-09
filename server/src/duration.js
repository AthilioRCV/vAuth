/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * duration.js - interpreta durações como "30d", "12h", "2w", "1w3d" ou "perm".
 */

const UNIDADES = {
  m: 60 * 1000, // minutos
  h: 60 * 60 * 1000, // horas
  d: 24 * 60 * 60 * 1000, // dias
  w: 7 * 24 * 60 * 60 * 1000, // semanas
};

const PERMANENTE = new Set(['perm', 'permanente', 'permanent', 'lifetime', 'vitalicia', 'vitalícia']);

/**
 * Converte um texto de duração.
 * Aceita uma ou mais partes no formato <número><unidade> (m, h, d, w), ex.: "30d", "1w3d12h".
 *
 * @param {string} texto
 * @returns {{ permanent: true, ms: null } | { permanent: false, ms: number } | null}
 *          null quando o formato é inválido.
 */
export function parseDuration(texto) {
  if (typeof texto !== 'string') return null;
  const valor = texto.trim().toLowerCase();
  if (!valor) return null;

  if (PERMANENTE.has(valor)) return { permanent: true, ms: null };

  const regex = /\s*(\d+)\s*([mhdw])/gy;
  let total = 0;
  let consumido = 0;
  let match;
  while ((match = regex.exec(valor)) !== null) {
    total += Number(match[1]) * UNIDADES[match[2]];
    consumido = regex.lastIndex;
  }

  if (consumido !== valor.length || total <= 0 || !Number.isSafeInteger(total)) return null;
  return { permanent: false, ms: total };
}

/**
 * Formata milissegundos em texto legível, ex.: "12d 3h 20m".
 * @param {number} ms
 */
export function formatDuration(ms) {
  if (ms <= 0) return '0m';
  const dias = Math.floor(ms / UNIDADES.d);
  const horas = Math.floor((ms % UNIDADES.d) / UNIDADES.h);
  const minutos = Math.floor((ms % UNIDADES.h) / UNIDADES.m);
  const partes = [];
  if (dias) partes.push(`${dias}d`);
  if (horas) partes.push(`${horas}h`);
  if (minutos || partes.length === 0) partes.push(`${minutos}m`);
  return partes.join(' ');
}

/**
 * Tempo restante até uma data de expiração (em ms desde a época).
 * @param {number|null} expiresAt null = permanente
 */
export function formatRemaining(expiresAt, agora = Date.now()) {
  if (expiresAt == null) return 'Permanente';
  const restante = expiresAt - agora;
  if (restante <= 0) return 'Expirada';
  return formatDuration(restante);
}

/**
 * Formata uma data (ms) no padrão brasileiro.
 * @param {number|null} ms
 */
export function formatDate(ms) {
  if (ms == null) return '—';
  return new Date(ms).toLocaleString('pt-BR');
}
