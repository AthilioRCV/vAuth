/*
 * vAuth - Servidor de licenças para scripts FiveM
 * Desenvolvido por Lucao (AthilioDev)
 *
 * index.js - ponto de entrada: carrega a configuração, abre o banco e inicia a API.
 */

import { styleText } from 'node:util';
import { DB_PATH, loadConfig } from './config.js';
import { openDatabase } from './db.js';
import { LicenseService } from './licenses.js';
import { createApp } from './api.js';
import { createAudit, createWebhook } from './webhook.js';
import { startConsole } from './console.js';

function main() {
  let cfg;
  try {
    cfg = loadConfig();
  } catch (e) {
    console.error(styleText('red', `✖ ${e.message}`));
    process.exit(1);
  }

  const repo = openDatabase(DB_PATH);
  const licenses = new LicenseService(repo);
  const webhook = createWebhook(cfg.webhookUrl);
  const audit = createAudit({ repo, webhook });

  const app = createApp({
    cfg,
    licenses,
    onValidate: (ev) => audit.validacao(ev),
    onRateLimit: ({ ip, rota }) =>
      audit.registrar({ ip, action: 'rate_limit', result: 'bloqueado', detail: rota }),
  });

  // Remove logs mais antigos que logRetentionDays (na inicialização e a cada 24h).
  const limparLogs = () => {
    const dias = Number(cfg.logRetentionDays);
    if (dias > 0) repo.limparLogsAntigos(Date.now() - dias * 24 * 60 * 60 * 1000);
  };
  limparLogs();
  setInterval(limparLogs, 24 * 60 * 60 * 1000).unref();

  const servidor = app.listen(cfg.port, cfg.host, () => {
    console.log();
    console.log(styleText(['bold', 'magenta'], '  vAuth — Servidor de licenças'));
    console.log(styleText('gray', '  Desenvolvido por Lucao (AthilioDev)'));
    console.log();
    console.log(`  ${styleText('green', '●')} API ouvindo em ${styleText('cyan', `http://${cfg.host}:${cfg.port}`)}`);
    console.log(`  ${styleText('green', '●')} URL pública:    ${styleText('cyan', cfg.apiUrl)}`);
    console.log(
      `  ${styleText(webhook.ativo ? 'green' : 'gray', '●')} Webhook Discord: ${webhook.ativo ? 'ativo' : 'desativado'}`
    );
    console.log();
    startConsole({ cfg, licenses, audit, encerrar });
  });

  servidor.on('error', (e) => {
    const msg = e.code === 'EADDRINUSE' ? `A porta ${cfg.port} já está em uso.` : e.message;
    console.error(styleText('red', `✖ Não foi possível iniciar a API: ${msg}`));
    process.exit(1);
  });

  let encerrando = false;
  const encerrar = () => {
    if (encerrando) return;
    encerrando = true;
    servidor.close();
    repo.fechar();
    process.exit(0);
  };
  process.on('SIGINT', encerrar);
  process.on('SIGTERM', encerrar);
}

main();
