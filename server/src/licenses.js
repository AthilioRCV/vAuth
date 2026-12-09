/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * licenses.js - regras de negócio das licenças. Console, API e painel usam esta camada.
 */

import { isIP } from 'node:net';
import { generateKey, normalizeKey, KEY_REGEX } from './crypto.js';
import { parseDuration, formatRemaining } from './duration.js';

/** Erro de regra de negócio, com mensagem pronta para exibir ao usuário. */
export class LicenseError extends Error {
  constructor(mensagem, codigo = 'erro') {
    super(mensagem);
    this.name = 'LicenseError';
    this.code = codigo;
  }
}

/** Motivos de recusa devolvidos pela validação. */
export const MOTIVOS = {
  ok: 'Licença válida',
  licenca_invalida: 'Formato de licença inválido',
  licenca_inexistente: 'Licença não encontrada',
  licenca_bloqueada: 'Licença bloqueada',
  licenca_expirada: 'Licença expirada',
  ip_divergente: 'IP diferente do vinculado à licença',
};

/** Remove o prefixo IPv4-mapeado (::ffff:) de um endereço. */
export function normalizeIp(ip) {
  if (typeof ip !== 'string') return null;
  const valor = ip.trim();
  return valor.startsWith('::ffff:') && isIP(valor.slice(7)) === 4 ? valor.slice(7) : valor;
}

export class LicenseService {
  /**
   * @param {ReturnType<import('./db.js').openDatabase>} repo
   */
  constructor(repo) {
    this.repo = repo;
  }

  /** Status calculado de uma licença. */
  status(lic, agora = Date.now()) {
    if (lic.blocked) return 'bloqueada';
    if (lic.expires_at != null && lic.expires_at <= agora) return 'expirada';
    if (!lic.ip) return 'aguardando';
    return 'ativa';
  }

  /** Representação da licença para console/painel, com campos calculados. */
  view(lic, agora = Date.now()) {
    return {
      ...lic,
      blocked: Boolean(lic.blocked),
      status: this.status(lic, agora),
      remaining: formatRemaining(lic.expires_at, agora),
      remaining_ms: lic.expires_at == null ? null : Math.max(0, lic.expires_at - agora),
    };
  }

  /** Busca uma licença ou lança erro se não existir. */
  obter(key) {
    const k = normalizeKey(key);
    if (!KEY_REGEX.test(k)) throw new LicenseError(`Key inválida: "${key}". Formato esperado: VAUTH-XXXX-XXXX-XXXX`, 'licenca_invalida');
    const lic = this.repo.buscarLicenca(k);
    if (!lic) throw new LicenseError(`Licença ${k} não encontrada.`, 'licenca_inexistente');
    return lic;
  }

  listar() {
    return this.repo.listarLicencas().map((l) => this.view(l));
  }

  info(key) {
    return this.view(this.obter(key));
  }

  /** Gera uma nova licença com a duração informada ("30d", "12h", "perm"...). */
  gerar(duracaoTexto, nota = null) {
    const duracao = parseDuration(duracaoTexto);
    if (!duracao) throw new LicenseError(`Duração inválida: "${duracaoTexto}". Use, por exemplo: 30d, 12h, 2w ou perm.`, 'duracao_invalida');

    const agora = Date.now();
    const expiresAt = duracao.permanent ? null : agora + duracao.ms;
    const notaLimpa = typeof nota === 'string' && nota.trim() ? nota.trim().slice(0, 200) : null;

    // Colisão é praticamente impossível (31^12 combinações), mas tentamos de novo por garantia.
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const key = generateKey();
      if (this.repo.buscarLicenca(key)) continue;
      return this.view(this.repo.criarLicenca({ key, createdAt: agora, expiresAt, note: notaLimpa }));
    }
    throw new LicenseError('Não foi possível gerar uma key única. Tente novamente.');
  }

  deletar(key) {
    const lic = this.obter(key);
    this.repo.deletarLicenca(lic.key);
    return this.view(lic);
  }

  /**
   * Soma tempo à validade. Se a licença já expirou, soma a partir de agora.
   * "perm" torna a licença permanente.
   */
  expandir(key, duracaoTexto) {
    const lic = this.obter(key);
    const duracao = parseDuration(duracaoTexto);
    if (!duracao) throw new LicenseError(`Duração inválida: "${duracaoTexto}". Use, por exemplo: 30d, 12h, 2w ou perm.`, 'duracao_invalida');

    if (duracao.permanent) {
      this.repo.definirExpiracao(lic.key, null);
    } else {
      if (lic.expires_at == null) throw new LicenseError(`A licença ${lic.key} já é permanente.`, 'ja_permanente');
      const base = Math.max(lic.expires_at, Date.now());
      this.repo.definirExpiracao(lic.key, base + duracao.ms);
    }
    return this.info(lic.key);
  }

  bloquear(key) {
    const lic = this.obter(key);
    this.repo.definirBloqueio(lic.key, true);
    return this.info(lic.key);
  }

  desbloquear(key) {
    const lic = this.obter(key);
    this.repo.definirBloqueio(lic.key, false);
    return this.info(lic.key);
  }

  /** Deixa o IP vazio: a próxima validação vincula o IP novo. */
  resetarIp(key) {
    const lic = this.obter(key);
    this.repo.definirIp(lic.key, null);
    return this.info(lic.key);
  }

  trocarIp(key, ip) {
    const lic = this.obter(key);
    const novo = normalizeIp(ip);
    if (!novo || !isIP(novo)) throw new LicenseError(`IP inválido: "${ip}".`, 'ip_invalido');
    this.repo.definirIp(lic.key, novo);
    return this.info(lic.key);
  }

  definirNota(key, nota) {
    const lic = this.obter(key);
    const limpa = typeof nota === 'string' && nota.trim() ? nota.trim().slice(0, 200) : null;
    this.repo.definirNota(lic.key, limpa);
    return this.info(lic.key);
  }

  /**
   * Valida uma licença para um IP.
   * Na primeira validação (IP vazio), o IP é vinculado automaticamente.
   *
   * @returns {{ ok: boolean, reason: string, key: string|null, expiresAt: number|null,
   *             ipVinculado: boolean, ipDivergente: boolean, ipEsperado: string|null }}
   */
  validar(keyBruta, ipBruto, agora = Date.now()) {
    const key = normalizeKey(keyBruta);
    const ip = normalizeIp(ipBruto);
    const base = { key: key || null, expiresAt: null, ipVinculado: false, ipDivergente: false, ipEsperado: null };

    if (!KEY_REGEX.test(key)) return { ...base, ok: false, reason: 'licenca_invalida' };

    const lic = this.repo.buscarLicenca(key);
    if (!lic) return { ...base, ok: false, reason: 'licenca_inexistente' };

    const comDados = { ...base, expiresAt: lic.expires_at, ipEsperado: lic.ip };
    if (lic.blocked) return { ...comDados, ok: false, reason: 'licenca_bloqueada' };
    if (lic.expires_at != null && lic.expires_at <= agora) return { ...comDados, ok: false, reason: 'licenca_expirada' };

    let ipVinculado = false;
    if (!lic.ip) {
      ipVinculado = this.repo.vincularIpSeVazio(key, ip);
      if (!ipVinculado) {
        // Outra requisição vinculou o IP ao mesmo tempo: relê e segue a regra normal.
        const atual = this.repo.buscarLicenca(key);
        if (atual?.ip !== ip) {
          this.repo.registrarTentativaIp(key, ip);
          return { ...comDados, ipEsperado: atual?.ip ?? null, ok: false, reason: 'ip_divergente', ipDivergente: true };
        }
      }
    } else if (lic.ip !== ip) {
      this.repo.registrarTentativaIp(key, ip);
      return { ...comDados, ok: false, reason: 'ip_divergente', ipDivergente: true };
    }

    this.repo.registrarUso(key, agora);
    return { ...comDados, ipEsperado: ip, ok: true, reason: 'ok', ipVinculado };
  }
}
