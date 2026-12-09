@echo off
rem ==========================================================================
rem  vAuth - Servidor de licenças para scripts FiveM
rem  Desenvolvido por Lucao (AthilioDev)
rem
rem  Verifica o Node.js, instala as dependências, roda o setup na primeira
rem  execução e inicia o servidor.
rem ==========================================================================
setlocal EnableDelayedExpansion
chcp 65001 >nul
title vAuth - Servidor de licenças
cd /d "%~dp0"

echo.
echo   vAuth - Servidor de licenças
echo   Desenvolvido por Lucao (AthilioDev)
echo.

rem --- 1. Node.js instalado? -------------------------------------------------
where node >nul 2>nul
if errorlevel 1 (
    echo   [ERRO] Node.js não encontrado.
    echo.
    echo   Instale o Node.js 22 LTS ou superior em: https://nodejs.org
    echo   Depois feche esta janela e abra o server.bat novamente.
    echo.
    pause
    exit /b 1
)

rem --- 2. Versão 22.13 ou superior? (exigida pelo node:sqlite) ---------------
for /f "tokens=1,2 delims=." %%a in ('node -p "process.versions.node"') do (
    set "NODE_MAJOR=%%a"
    set "NODE_MINOR=%%b"
)
set "VERSAO_OK=1"
if !NODE_MAJOR! LSS 22 set "VERSAO_OK=0"
if !NODE_MAJOR! EQU 22 if !NODE_MINOR! LSS 13 set "VERSAO_OK=0"
if "!VERSAO_OK!"=="0" (
    echo   [ERRO] Sua versão do Node.js é !NODE_MAJOR!.!NODE_MINOR!, mas o vAuth precisa da 22.13 ou superior.
    echo.
    echo   O banco de dados usa o módulo nativo node:sqlite, disponível a partir dessa versão.
    echo   Baixe a versão LTS mais recente em: https://nodejs.org
    echo   Depois feche esta janela e abra o server.bat novamente.
    echo.
    pause
    exit /b 1
)
echo   [OK] Node.js !NODE_MAJOR!.!NODE_MINOR! encontrado.

rem --- 3. Dependências --------------------------------------------------------
if not exist "node_modules\" (
    echo   [..] Instalando dependências ^(primeira execução^)...
    call npm install --omit=dev --no-audit --no-fund
    if errorlevel 1 (
        echo.
        echo   [ERRO] Falha ao instalar as dependências. Verifique sua conexão e tente novamente.
        pause
        exit /b 1
    )
    echo   [OK] Dependências instaladas.
)

rem --- 4. Setup na primeira execução -----------------------------------------
if not exist "data\config.json" (
    node --disable-warning=ExperimentalWarning src\setup.js
    if not exist "data\config.json" (
        echo.
        echo   [ERRO] O setup não foi concluído. Abra o server.bat novamente para configurar.
        pause
        exit /b 1
    )
)

rem --- 5. Inicia o servidor ---------------------------------------------------
node --disable-warning=ExperimentalWarning src\index.js
echo.
echo   Servidor encerrado.
pause
endlocal
