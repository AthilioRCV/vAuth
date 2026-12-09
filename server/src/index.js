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
  const app = createApp({ cfg, licenses });

  const servidor = app.listen(cfg.port, cfg.host, () => {
    console.log();
    console.log(styleText(['bold', 'magenta'], '  vAuth — Servidor de licenças'));
    console.log(styleText('gray', '  Desenvolvido por Lucao (AthilioDev)'));
    console.log();
    console.log(`  ${styleText('green', '●')} API ouvindo em ${styleText('cyan', `http://${cfg.host}:${cfg.port}`)}`);
    console.log(`  ${styleText('green', '●')} URL pública:    ${styleText('cyan', cfg.apiUrl)}`);
    console.log();
  });

  servidor.on('error', (e) => {
    const msg = e.code === 'EADDRINUSE' ? `A porta ${cfg.port} já está em uso.` : e.message;
    console.error(styleText('red', `✖ Não foi possível iniciar a API: ${msg}`));
    process.exit(1);
  });

  const encerrar = () => {
    servidor.close();
    repo.fechar();
    process.exit(0);
  };
  process.on('SIGINT', encerrar);
  process.on('SIGTERM', encerrar);
}

main();
