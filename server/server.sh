#!/usr/bin/env bash
# ==========================================================================
#  vAuth - Servidor de licenças para scripts FiveM
#  Desenvolvido por Lucao (AthilioDev)
#
#  Verifica o Node.js, instala as dependências, roda o setup na primeira
#  execução e inicia o servidor.
#  Uso: chmod +x server.sh && ./server.sh
# ==========================================================================
set -euo pipefail
cd "$(dirname "$0")"

VERDE='\033[0;32m'; VERMELHO='\033[0;31m'; AMARELO='\033[1;33m'; ROXO='\033[1;35m'; CINZA='\033[0;90m'; SEM_COR='\033[0m'

ok()   { echo -e "  ${VERDE}[OK]${SEM_COR} $1"; }
info() { echo -e "  ${AMARELO}[..]${SEM_COR} $1"; }
erro() { echo -e "  ${VERMELHO}[ERRO]${SEM_COR} $1"; }

echo
echo -e "  ${ROXO}vAuth - Servidor de licenças${SEM_COR}"
echo -e "  ${CINZA}Desenvolvido por Lucao (AthilioDev)${SEM_COR}"
echo

# --- 1. Node.js instalado? -------------------------------------------------
if ! command -v node >/dev/null 2>&1; then
  erro "Node.js não encontrado."
  echo
  echo "  Instale o Node.js 22 LTS ou superior: https://nodejs.org"
  echo "  Em Debian/Ubuntu, por exemplo:"
  echo "    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -"
  echo "    sudo apt-get install -y nodejs"
  echo
  exit 1
fi

# --- 2. Versão 22.13 ou superior? (exigida pelo node:sqlite) ---------------
VERSAO="$(node -p 'process.versions.node')"
MAJOR="${VERSAO%%.*}"
RESTO="${VERSAO#*.}"
MINOR="${RESTO%%.*}"
if (( MAJOR < 22 )) || (( MAJOR == 22 && MINOR < 13 )); then
  erro "Sua versão do Node.js é ${VERSAO}, mas o vAuth precisa da 22.13 ou superior."
  echo
  echo "  O banco de dados usa o módulo nativo node:sqlite, disponível a partir dessa versão."
  echo "  Atualize pelo site oficial (https://nodejs.org) ou com o nvm:"
  echo "    nvm install 22 && nvm use 22"
  echo
  exit 1
fi
ok "Node.js ${VERSAO} encontrado."

# --- 3. Dependências --------------------------------------------------------
if [ ! -d node_modules ]; then
  info "Instalando dependências (primeira execução)..."
  if ! npm install --omit=dev --no-audit --no-fund; then
    erro "Falha ao instalar as dependências. Verifique sua conexão e tente novamente."
    exit 1
  fi
  ok "Dependências instaladas."
fi

# --- 4. Setup na primeira execução -----------------------------------------
if [ ! -f data/config.json ]; then
  node --disable-warning=ExperimentalWarning src/setup.js || true
  if [ ! -f data/config.json ]; then
    erro "O setup não foi concluído. Rode ./server.sh novamente para configurar."
    exit 1
  fi
fi

# --- 5. Inicia o servidor ---------------------------------------------------
exec node --disable-warning=ExperimentalWarning src/index.js
