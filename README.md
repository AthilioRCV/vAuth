<div align="center">

# vAuth

**Sistema de licenças para scripts FiveM, com servidor próprio, painel web e respostas assinadas com HMAC-SHA256.**

![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=node.js&logoColor=white)
![Lua](https://img.shields.io/badge/Lua-5.4-2C2D72?logo=lua&logoColor=white)
![FiveM](https://img.shields.io/badge/FiveM-standalone-F40552)
![Licença](https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-blue)

Desenvolvido por **Lucao (AthilioDev)**

</div>

---

## Sumário

- [O que é](#o-que-é)
- [Funcionalidades](#funcionalidades)
- [Como funciona](#como-funciona)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Comandos do console](#comandos-do-console)
- [Painel web](#painel-web)
- [API](#api)
- [Assinatura das respostas](#assinatura-das-respostas)
- [Integração com outros scripts](#integração-com-outros-scripts)
- [Configuração avançada](#configuração-avançada)
- [Limitações de segurança](#limitações-de-segurança)
- [FAQ](#faq)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Suporte e contato](#suporte-e-contato)

---

## O que é

O vAuth tem duas partes:

| Parte | Onde roda | Função |
| --- | --- | --- |
| **`server/`** | Na sua VPS | Servidor de licenças em Node.js: guarda as licenças, responde às validações, tem console de comandos e painel web. |
| **`resource/`** | No servidor FiveM do cliente | Resource Lua que lê a licença, consulta a API, confere a assinatura da resposta e para o script se a licença não for válida. |

Você gera uma licença, entrega a key para o cliente, e ele coloca no `license.json`. Na primeira execução o IP do servidor dele é vinculado automaticamente à licença. A partir daí, a mesma key em outro IP é recusada.

---

## Funcionalidades

- **Keys no formato `VAUTH-XXXX-XXXX-XXXX`**, geradas com RNG criptográfico e sem caracteres ambíguos (sem `0/O`, `1/I/L`).
- **Validade flexível**: `30d`, `12h`, `2w`, combinações como `1w3d`, ou `perm` (permanente).
- **Vínculo automático de IP** na primeira execução, com reset e troca manual.
- **Respostas assinadas com HMAC-SHA256**, com nonce e verificação de horário contra respostas falsificadas ou repetidas.
- **SHA-256/HMAC em Lua 5.4 puro** no resource, validado com os vetores de teste oficiais (FIPS 180-4 e RFC 4231).
- **Revalidação periódica** com tolerância a quedas da API (até 3 falhas seguidas, configurável).
- **Console interativo** com comandos coloridos (`/gerar-license`, `/bloquear`, `/reset-ip`...).
- **Painel web** escuro, responsivo e sem framework: busca, filtros, status, tempo restante, ações e aba de logs.
- **Logs** de todas as validações e ações administrativas, com envio opcional para um **webhook do Discord**.
- **Rate limit** por IP na API e no login do painel.
- **Setup guiado** na primeira execução, que já gera o `config.lua` do resource ("Servidor e script vinculados ✔").
- **Uma única dependência** (`express`). O banco usa o `node:sqlite`, nativo do Node, sem compilar nada.

---

## Como funciona

```mermaid
sequenceDiagram
    autonumber
    participant R as Resource (FiveM do cliente)
    participant A as API vAuth (sua VPS)
    participant D as Banco (SQLite)

    R->>R: Lê license.json e gera um nonce aleatório
    R->>A: POST /api/validate { license, nonce, resource }
    A->>D: Busca a licença
    alt IP ainda não vinculado
        A->>D: Vincula o IP de origem à licença
    else IP diferente do vinculado
        A->>D: Registra a tentativa (last_ip_attempt)
    end
    A->>D: Grava o log da validação
    A-->>R: { ok, reason, expires_at, nonce, ts, sig }
    R->>R: Confere HMAC, nonce e ts (até 60 s)
    alt ok = true e assinatura válida
        R->>R: Auth.Valid = true e evento vauth:authorized
    else recusada com assinatura válida
        R->>R: Evento vauth:unauthorized e StopResource
    else API fora do ar ou assinatura inválida
        R->>R: Conta uma falha (para após 3 seguidas)
    end
    loop A cada Config.CheckInterval minutos
        R->>A: Revalida
    end
```

---

## Requisitos

- **Node.js 22.13 ou superior** na VPS ([nodejs.org](https://nodejs.org)). O banco usa o módulo nativo `node:sqlite`, que funciona sem flags a partir dessa versão. O `server.bat`/`server.sh` confere isso e explica o que fazer se a versão for antiga.
- **FXServer** recente no servidor do cliente, com suporte a `lua54 'yes'`.
- Uma **porta TCP liberada** na VPS (padrão `4000`).

---

## Instalação

### 1. Baixe o projeto na VPS

```bash
git clone https://github.com/AthilioRCV/vAuth.git
cd vAuth/server
```

### 2. Inicie o servidor de licenças

| Sistema | Comando |
| --- | --- |
| Windows | Dê dois cliques em `server\server.bat` |
| Linux | `chmod +x server.sh && ./server.sh` |

O script verifica o Node, instala as dependências (`npm install`) e, na primeira vez, abre o **setup**.

### 3. Responda ao setup

| Pergunta | Exemplo | Observação |
| --- | --- | --- |
| Porta da API | `4000` | Padrão: 4000 |
| Senha do painel admin | `********` | Mínimo de 8 caracteres. É salva com hash **scrypt**. |
| URL pública da API | `http://203.0.113.10:4000` | O endereço que os servidores FiveM vão acessar. |
| Webhook do Discord | `https://discord.com/api/webhooks/...` | Opcional. Enter para pular. |
| Pasta do resource | `../resource` | Onde o `config.lua` será gerado. |

Ao final, o setup gera uma `secret` aleatória de 32 bytes, salva tudo em `server/data/config.json` e escreve o `resource/config.lua`:

```
✔ Configuração salva em .../server/data/config.json
✔ config.lua gerado em .../resource/config.lua

  Servidor e script vinculados ✔
```

> 📸 _Print do setup_

### 4. Libere a porta no firewall da VPS

**Windows** (PowerShell como administrador):

```powershell
New-NetFirewallRule -DisplayName "vAuth API" -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow
```

**Linux** (ufw):

```bash
sudo ufw allow 4000/tcp
```

Se a VPS tiver firewall no painel do provedor (AWS, Oracle, Hetzner...), libere a porta lá também.

### 5. Gere uma licença

No console do servidor:

```
vauth> /gerar-license 30d Cliente Fulano

  ✔ Licença gerada: VAUTH-7KQ2-M9XA-P4TZ
  Validade: 29d 23h 59m (até 08/01/2027, 14:32:10)
  Nota: Cliente Fulano
  O IP será vinculado automaticamente na primeira execução.
```

Ou pelo painel web, em **+ Gerar licença**.

### 6. Instale o resource no servidor FiveM

1. Copie a pasta `resource/` para `resources/` do FXServer e renomeie para **`vauth`**.
2. Confira se o `config.lua` gerado no passo 3 está dentro dela. Se o servidor de licenças roda em outra máquina, copie o arquivo para lá.
3. Crie o `license.json` com a key do cliente (modelo em `license.example.json`):

   ```json
   {
       "license": "VAUTH-7KQ2-M9XA-P4TZ"
   }
   ```

4. Adicione ao `server.cfg`:

   ```cfg
   ensure vauth
   ```

Ao iniciar, o console do FiveM mostra:

```
[vauth] Validando licença VAUTH-7KQ2-M9XA-P4TZ...
[vauth] Licença autorizada (restam 29d 23h 59m).
```

> 📸 _Print do console do FiveM_

---

## Comandos do console

Os comandos funcionam com ou sem a barra inicial. A tecla **Tab** completa o nome do comando.

| Comando | Descrição |
| --- | --- |
| `/help` | Lista os comandos. |
| `/gerar-license <duração> [nota]` | Gera uma licença. Duração: `30d`, `12h`, `2w`, `1w3d` ou `perm`. |
| `/del-license <key>` | Deleta uma licença. |
| `/expand-license <key> <duração>` | Soma tempo à validade. Se já expirou, conta a partir de agora. `perm` torna permanente. |
| `/gerenciar-license <key>` | Abre o painel no navegador já nessa licença e mostra o link. |
| `/listar-licenses` | Lista todas as licenças com status, tempo restante e IP. |
| `/info-license <key>` | Mostra todos os detalhes de uma licença. |
| `/bloquear <key>` | Bloqueia a licença. O resource para na próxima revalidação. |
| `/desbloquear <key>` | Desbloqueia a licença. |
| `/reset-ip <key>` | Libera o IP. A próxima execução vincula o IP novo. |
| `/trocar-ip <key> <ip>` | Define manualmente o IP vinculado. |
| `/sair` | Encerra o servidor. |

**Unidades de duração:** `m` (minutos), `h` (horas), `d` (dias), `w` (semanas).

> 📸 _Print do console_

---

## Painel web

Acesse `http://IP-DA-VPS:4000/panel` e entre com a senha definida no setup.

- Cards com o total de licenças por status (clique para filtrar).
- Tabela com busca por key, IP ou nota.
- Status: **Ativa**, **Aguardando 1º uso**, **Expirada** e **Bloqueada**.
- Ações: gerar, expandir tempo, bloquear/desbloquear, resetar IP, trocar IP, editar nota, deletar (com confirmação) e copiar a key.
- Aba de **logs** com filtro por licença.
- `?license=KEY` na URL abre direto naquela licença (é o que o `/gerenciar-license` usa).

A sessão fica num cookie `httpOnly` e `SameSite=Strict`, assinado com a secret e válido por 12 horas. O login aceita 5 tentativas por minuto por IP.

> 📸 _Print do painel: lista de licenças_
>
> 📸 _Print do painel: detalhes de uma licença_
>
> 📸 _Print do painel: logs_

---

## API

### `POST /api/validate`

Usada pelo resource. Limite padrão: **20 requisições por minuto por IP**.

**Requisição**

```json
{
  "license": "VAUTH-7KQ2-M9XA-P4TZ",
  "nonce": "5f2c9a0e1b7d4c3a8e6f0d2b9c1a7e4f",
  "resource": "vauth"
}
```

| Campo | Regra |
| --- | --- |
| `license` | Key da licença. |
| `nonce` | 16 a 128 caracteres `[A-Za-z0-9_-]`, gerado a cada chamada. |
| `resource` | Opcional. Nome do resource, só para os logs. |

**Resposta (HTTP 200)**

```json
{
  "ok": true,
  "reason": "ok",
  "message": "Licença válida",
  "expires_at": 1799388628,
  "nonce": "5f2c9a0e1b7d4c3a8e6f0d2b9c1a7e4f",
  "ts": 1796796628,
  "sig": "1f03c85082e86b50d6859b7f34fe792ec6ab2b8666e07b06b3e7caa21f64ccb4"
}
```

| Campo | Descrição |
| --- | --- |
| `ok` | `true` se a licença é válida para este IP. |
| `reason` | `ok`, `licenca_invalida`, `licenca_inexistente`, `licenca_bloqueada`, `licenca_expirada` ou `ip_divergente`. |
| `expires_at` | Expiração em Unix **segundos**, ou `null` se for permanente. |
| `nonce` | O mesmo nonce enviado. |
| `ts` | Horário do servidor em Unix segundos. |
| `sig` | Assinatura HMAC-SHA256 em hex (veja abaixo). |

**Regras da validação**

1. Licença inexistente, bloqueada ou expirada é recusada.
2. Se a licença ainda não tem IP, o IP de origem é vinculado (primeira execução).
3. Se o IP for diferente do vinculado, a validação é recusada, a tentativa é gravada em `last_ip_attempt` e o webhook recebe um alerta.
4. O IP vem da conexão TCP (`req.socket.remoteAddress`, com `::ffff:` normalizado). O cabeçalho `X-Forwarded-For` **só** é considerado com `trustProxy: true` no `config.json`.

Respostas de erro antes da validação (nonce inválido, JSON malformado) usam HTTP 400 e não são assinadas. Rate limit usa HTTP 429 com `Retry-After`.

### Outras rotas

| Rota | Acesso | Descrição |
| --- | --- | --- |
| `GET /api/health` | Público | Verificação de disponibilidade. |
| `GET /panel`, `GET /login` | Login | Painel web. |
| `/api/admin/*` | Login | Rotas usadas pelo painel (licenças e logs). |

---

## Assinatura das respostas

A API assina cada resposta de validação com a `secret` gerada no setup:

```
mensagem = nonce | ok | expires_at | ts
sig      = HMAC-SHA256(secret, mensagem)   (hex minúsculo)
```

- `ok` vira o texto `true` ou `false`.
- `expires_at` vira o número inteiro, ou o texto `null` quando a licença é permanente.
- `ts` é o número inteiro.

Exemplo: `5f2c9a0e1b7d4c3a8e6f0d2b9c1a7e4f|true|1799388628|1796796628`

O resource só aceita a resposta se:

1. a assinatura bater (comparação em tempo constante);
2. o `nonce` for o mesmo que ele acabou de gerar, o que impede repetir uma resposta antiga;
3. o `ts` estiver a no máximo **60 segundos** do relógio local, o que limita a janela de reaproveitamento.

Com isso, um "ok" falso injetado no caminho, uma resposta trocada de `ok:false` para `ok:true` ou uma resposta antiga repetida não funcionam sem a secret.

**Como o resource trata cada caso**

| Situação | Comportamento |
| --- | --- |
| `ok: true` com assinatura válida | Autoriza (`Auth.Valid = true`, evento `vauth:authorized`). |
| `ok: false` com assinatura válida | Recusa na hora: evento `vauth:unauthorized` e `StopResource`. |
| API fora do ar, HTTP 5xx/429, assinatura inválida, nonce diferente ou `ts` fora da tolerância | Conta como **falha**. Com `Config.MaxFailures` (padrão 3) falhas seguidas, o resource para. |

---

## Integração com outros scripts

### Export

```lua
-- Em qualquer resource do servidor
if not exports.vauth:isAuthorized() then
    print("Licença não autorizada. Recurso desativado.")
    return
end
```

### Eventos

Os eventos são locais do servidor (`TriggerEvent`), não são net events, então clientes não conseguem dispará-los.

```lua
AddEventHandler("vauth:authorized", function(info)
    -- info.license    -> "VAUTH-XXXX-XXXX-XXXX"
    -- info.expiresAt  -> Unix (segundos) ou nil se for permanente
    print("Licença ok, iniciando o script...")
end)

AddEventHandler("vauth:unauthorized", function(info)
    -- info.license, info.reason
    print("Licença recusada: " .. info.reason)
end)
```

> Um resource que inicia depois do `vauth` perde o evento `vauth:authorized`. Nesse caso, use o export.

### Exemplo completo

```lua
-- fxmanifest.lua do seu script
dependency 'vauth'
```

```lua
-- server.lua do seu script
local iniciado = false

local function iniciar()
    if iniciado then return end
    iniciado = true
    -- ... código do seu script ...
end

AddEventHandler("vauth:authorized", iniciar)

CreateThread(function()
    if exports.vauth:isAuthorized() then iniciar() end
end)
```

> ⚠️ Para scripts pagos, leia as [limitações de segurança](#limitações-de-segurança) antes de depender só do export.

---

## Configuração avançada

### `server/data/config.json`

Gerado pelo setup. Nunca versione este arquivo: ele contém a secret e o hash da senha.

| Chave | Padrão | Descrição |
| --- | --- | --- |
| `port` | `4000` | Porta da API e do painel. |
| `host` | `0.0.0.0` | Interface de rede. Use `127.0.0.1` se ficar atrás de um proxy na mesma máquina. |
| `apiUrl` | — | URL pública (vai para o `config.lua`). |
| `secret` | aleatória | 32 bytes em hex. Assina as respostas e as sessões do painel. |
| `panelPasswordHash` | — | Hash scrypt da senha do painel. |
| `webhookUrl` | `""` | Webhook do Discord para logs. |
| `resourcePath` | `../resource` | Pasta onde o `config.lua` é gerado. |
| `trustProxy` | `false` | Aceita `X-Forwarded-For`. **Ative só atrás de um proxy reverso confiável.** |
| `checkInterval` | `5` | Minutos entre revalidações (vai para o `config.lua`). |
| `rateLimit.windowMs` / `rateLimit.max` | `60000` / `20` | Janela e limite de validações por IP. |
| `logRetentionDays` | `30` | Logs mais antigos são apagados automaticamente. |

Para reconfigurar tudo: `npm run setup` (dentro de `server/`).

### `resource/config.lua`

Gerado pelo setup (modelo em `config.example.lua`).

| Chave | Descrição |
| --- | --- |
| `Config.ApiUrl` | URL pública da API. |
| `Config.Secret` | Mesma secret do servidor. |
| `Config.CheckInterval` | Minutos entre revalidações. |
| `Config.MaxFailures` | Falhas seguidas toleradas antes de parar (padrão 3). |
| `Config.RetryDelay` | Opcional. Segundos entre tentativas na inicialização, quando a API não responde (padrão 15). |

### HTTPS

Para usar HTTPS, coloque a API atrás de um proxy reverso (Nginx, Caddy ou Cloudflare Tunnel), defina `host: "127.0.0.1"` e `trustProxy: true`, e use a URL `https://` no setup. O proxy precisa **sobrescrever** o `X-Forwarded-For` com o IP real do cliente.

---

## Limitações de segurança

Nenhum sistema de licença que roda na máquina do cliente é inviolável. Para ser transparente, o que o vAuth **protege** e o que **não protege**:

### Protege contra

- **Compartilhamento de licença e de IP**: a key fica presa ao IP da primeira execução. Outra máquina usando a mesma key é recusada e gera alerta.
- **Falsificação de resposta por terceiros**: sem a secret, ninguém no caminho (DNS, proxy, rede) consegue forjar um "ok", trocar um `false` por `true` ou repetir uma resposta antiga (nonce + `ts`).
- **Uso depois de expirar ou de ser bloqueada**: a revalidação periódica derruba o resource em até `CheckInterval` minutos.

### Não protege contra

- **Quem tem o código pode remover a checagem.** O resource roda no servidor do cliente. Quem tem os arquivos `.lua` pode apagar a validação, trocar o `isAuthorized` por um `return true` ou substituir o resource `vauth` por um falso com o mesmo export.
- **A secret fica no servidor do cliente.** O `config.lua` contém a secret usada para conferir a assinatura (HMAC é simétrico). Quem extrair a secret e apontar o `ApiUrl` para um servidor próprio consegue forjar respostas válidas. A assinatura protege contra terceiros, não contra o próprio dono dos arquivos.
- **Ofuscação só dificulta.** Ofuscar o código (ou usar o escrow de assets do Cfx.re) aumenta o trabalho, mas não impede um atacante determinado.

### Recomendações

- Embuta a chamada de validação **dentro** do script que você vende, em vez de depender só do resource `vauth` separado.
- Use **uma secret por produto**, ou mesmo por cliente, para limitar o estrago se uma vazar.
- Coloque a API atrás de **HTTPS**.
- Para produtos comerciais, considere o **[Asset Escrow do Cfx.re](https://docs.fivem.net/docs/developers/asset-escrow/)** junto com o vAuth.

Para reportar uma vulnerabilidade, veja a [Política de Segurança](.github/SECURITY.md).

---

## FAQ

<details>
<summary><b>O cliente trocou de VPS. Como libero a licença?</b></summary>

Use `/reset-ip <key>` (ou **Resetar IP** no painel). A próxima execução vincula o IP novo. Se você já sabe o IP, use `/trocar-ip <key> <ip>`.
</details>

<details>
<summary><b>O resource mostra "assinatura inválida".</b></summary>

A secret do `config.lua` não é a mesma do `server/data/config.json`. Isso acontece quando o setup foi refeito. Copie o `config.lua` gerado de novo para o resource. Se a resposta estiver passando por algum proxy que altera o corpo, isso também causa o erro.
</details>

<details>
<summary><b>O resource mostra "horário da resposta fora da tolerância".</b></summary>

O relógio do servidor FiveM ou da VPS está errado (mais de 60 s de diferença). Ative a sincronização de horário (NTP) nas duas máquinas.
</details>

<details>
<summary><b>A API ficou fora do ar. Os servidores dos clientes caem na hora?</b></summary>

Não. O resource tolera até `Config.MaxFailures` falhas seguidas (padrão 3). Com revalidação a cada 5 minutos, isso dá cerca de 15 minutos para a API voltar.
</details>

<details>
<summary><b>Todas as validações aparecem com o IP 127.0.0.1 ou o IP do meu proxy.</b></summary>

A API está atrás de um proxy reverso. Ative `trustProxy: true` no `config.json` e configure o proxy para enviar o `X-Forwarded-For`. Não ative isso sem proxy: qualquer um poderia mandar um IP falso no cabeçalho.
</details>

<details>
<summary><b>Dá erro "node:sqlite" ou "No such built-in module".</b></summary>

Sua versão do Node é antiga. Instale a **22.13 ou superior** em [nodejs.org](https://nodejs.org).
</details>

<details>
<summary><b>Como rodo o servidor em segundo plano no Linux?</b></summary>

Com `pm2` (`pm2 start src/index.js --name vauth --node-args="--disable-warning=ExperimentalWarning"`) ou com um serviço `systemd`. Sem terminal, o console de comandos fica indisponível, mas o painel web continua funcionando.
</details>

<details>
<summary><b>Esqueci a senha do painel.</b></summary>

Rode `npm run setup` dentro de `server/` para gerar uma configuração nova. Isso também gera uma **secret nova**, então copie o `config.lua` atualizado para os resources. As licenças são mantidas: elas ficam no banco, não no config.
</details>

---

## Estrutura do projeto

```
vAuth/
├── server/                   # Servidor de licenças (roda na VPS)
│   ├── server.bat            # Inicialização no Windows
│   ├── server.sh             # Inicialização no Linux
│   ├── package.json
│   ├── src/
│   │   ├── index.js          # Inicia API, painel e console
│   │   ├── setup.js          # Assistente da primeira execução
│   │   ├── config.js         # Leitura do config.json e geração do config.lua
│   │   ├── db.js             # Banco (node:sqlite)
│   │   ├── licenses.js       # Regras de negócio
│   │   ├── duration.js       # Parser de "30d", "12h", "2w", "perm"
│   │   ├── crypto.js         # HMAC-SHA256, keys, scrypt e sessões
│   │   ├── api.js            # Rotas HTTP
│   │   ├── auth.js           # Login e sessão do painel
│   │   ├── admin.js          # Rotas /api/admin/*
│   │   ├── console.js        # Comandos do terminal
│   │   ├── webhook.js        # Logs e webhook do Discord
│   │   └── ratelimit.js      # Rate limit por IP
│   ├── panel/                # Painel web (HTML/CSS/JS puro)
│   └── data/                 # Banco e config.json (fora do Git)
├── resource/                 # Resource FiveM (pasta "vauth")
│   ├── fxmanifest.lua
│   ├── config.example.lua    # Modelo (o config.lua real é gerado pelo setup)
│   ├── license.example.json
│   ├── sha2.lua              # SHA-256 + HMAC em Lua 5.4 puro
│   └── server.lua
├── .github/                  # Código de conduta, contribuição e segurança
├── LICENSE
└── README.md
```

---

## Suporte e contato

- **Discord:** `lu.cao`
- **E-mail:** contato@athiliodev.com.br
- **Website:** https://athiliorcv.github.io/complexo-v4/

Contribuições são bem-vindas: veja o [guia de contribuição](.github/CONTRIBUTING.md).

---

<div align="center">

Desenvolvido por **Lucao (AthilioDev)** · Licenciado sob a [AGPL-3.0](LICENSE)

</div>
