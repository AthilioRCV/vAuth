--[[
    vAuth - Validação de licença para scripts FiveM
    Desenvolvido por Lucao (AthilioDev)

    Arquivos do resource:
      config.lua    -> gerado pelo setup do servidor de licenças (ApiUrl, Secret, CheckInterval)
      license.json  -> { "license": "VAUTH-XXXX-XXXX-XXXX" }
      sha2.lua      -> SHA-256 / HMAC-SHA256 em Lua puro
]]

local RESOURCE = GetCurrentResourceName()

Auth = {
    Valid = false,
    License = nil,
    ExpiresAt = nil,
}

-- ---------------------------------------------------------------------------
-- Mensagens no console
-- ---------------------------------------------------------------------------

local function log(cor, msg)
    print(("%s[%s]^7 %s"):format(cor, RESOURCE, msg))
end

local function logOk(msg) log("^2", msg) end
local function logErro(msg) log("^1", msg) end
local function logAviso(msg) log("^3", msg) end
local function logInfo(msg) log("^5", msg) end

--- Para o resource. Executado no próximo tick para não interromper o script atual no meio.
local function pararResource()
    CreateThread(function()
        Wait(0)
        StopResource(RESOURCE)
    end)
end

-- ---------------------------------------------------------------------------
-- Configuração e licença
-- ---------------------------------------------------------------------------

--- Confere se o config.lua foi gerado pelo setup.
local function configValida()
    if type(Config) ~= "table" then
        return false, "config.lua não encontrado."
    end
    if type(Config.ApiUrl) ~= "string" or not Config.ApiUrl:match("^https?://") then
        return false, "Config.ApiUrl inválida no config.lua."
    end
    if type(Config.Secret) ~= "string" or not Config.Secret:match("^%x+$") or #Config.Secret ~= 64 then
        return false, "Config.Secret inválida no config.lua."
    end
    return true
end

local function mostrarAjudaConfig(motivo)
    logErro(motivo)
    logInfo("Como configurar:")
    print("   1. Na VPS, rode o server.bat (Windows) ou ./server.sh (Linux) e conclua o setup.")
    print("   2. O setup gera o arquivo config.lua dentro da pasta deste resource.")
    print("   3. Se o servidor de licenças estiver em outra máquina, copie esse config.lua para cá.")
    print("   Veja o modelo em config.example.lua.")
end

--- Lê a licença do license.json.
--- @return string|nil licenca, string|nil motivo
local function lerLicenca()
    local conteudo = LoadResourceFile(RESOURCE, "license.json")
    if not conteudo or conteudo:match("^%s*$") then
        return nil, "Arquivo license.json não encontrado ou vazio."
    end

    local ok, dados = pcall(json.decode, conteudo)
    if not ok or type(dados) ~= "table" then
        return nil, "license.json com JSON inválido."
    end

    local licenca = dados.license
    if type(licenca) ~= "string" or licenca:match("^%s*$") or licenca == "VAUTH-XXXX-XXXX-XXXX" then
        return nil, "Nenhuma licença definida no license.json."
    end
    return licenca:gsub("%s", ""):upper()
end

local function mostrarAjudaLicenca(motivo)
    logErro(motivo)
    logInfo("Como configurar:")
    print("   1. Peça sua licença ao desenvolvedor do script (formato VAUTH-XXXX-XXXX-XXXX).")
    print("   2. Crie o arquivo license.json na pasta do resource '" .. RESOURCE .. "' com o conteúdo:")
    print('        { "license": "VAUTH-XXXX-XXXX-XXXX" }')
    print("   3. Reinicie o resource:  ensure " .. RESOURCE)
    print("   Veja o modelo em license.example.json.")
end

-- ---------------------------------------------------------------------------
-- Validação assinada
-- ---------------------------------------------------------------------------

local TOLERANCIA_TS = 60          -- segundos aceitos de diferença entre o relógio da API e o local
local ESPERA_PADRAO = 15          -- segundos entre tentativas na inicialização quando a API não responde

local MOTIVOS = {
    licenca_invalida = "Formato de licença inválido.",
    licenca_inexistente = "Licença não encontrada.",
    licenca_bloqueada = "Licença bloqueada pelo desenvolvedor.",
    licenca_expirada = "Licença expirada.",
    ip_divergente = "Esta licença está vinculada a outro IP.",
}

local falhasSeguidas = 0
local contadorNonce = 0
local encerrado = false

--- Gera um nonce aleatório de 32 caracteres hex.
local function gerarNonce()
    contadorNonce = contadorNonce + 1
    local entropia = table.concat({
        tostring(os.time()), tostring(os.clock()), tostring(GetGameTimer()),
        tostring(math.random(0, 0x7fffffff)), tostring(math.random(0, 0x7fffffff)),
        tostring(contadorNonce), tostring({}), Config.Secret,
    }, "|")
    return SHA2.sha256(entropia):sub(1, 32)
end

--- Converte um número do JSON para inteiro em texto (o JSON pode chegar como float).
local function inteiroTexto(valor)
    if type(valor) ~= "number" then return nil end
    local inteiro = math.tointeger(math.floor(valor))
    return inteiro and string.format("%d", inteiro) or nil
end

--- Formata segundos como "12d 3h 20m".
local function formatarRestante(segundos)
    if segundos <= 0 then return "0m" end
    local d = segundos // 86400
    local h = (segundos % 86400) // 3600
    local m = (segundos % 3600) // 60
    local partes = {}
    if d > 0 then partes[#partes + 1] = d .. "d" end
    if h > 0 then partes[#partes + 1] = h .. "h" end
    if m > 0 or #partes == 0 then partes[#partes + 1] = m .. "m" end
    return table.concat(partes, " ")
end

--- Confere a resposta da API: assinatura HMAC, nonce e horário.
--- @return table|nil dados, string|nil motivo
local function verificarResposta(corpo, nonceEnviado)
    local ok, dados = pcall(json.decode, corpo or "")
    if not ok or type(dados) ~= "table" then
        return nil, "resposta da API ilegível"
    end
    if type(dados.sig) ~= "string" or type(dados.nonce) ~= "string" then
        return nil, dados.message and ("API: " .. tostring(dados.message)) or "resposta sem assinatura"
    end
    if not SHA2.equals(dados.nonce, nonceEnviado) then
        return nil, "nonce da resposta não confere (possível resposta repetida)"
    end

    local ts = inteiroTexto(dados.ts)
    if not ts then
        return nil, "resposta sem horário (ts)"
    end
    if math.abs(os.time() - tonumber(ts)) > TOLERANCIA_TS then
        return nil, "horário da resposta fora da tolerância de 60s (confira o relógio do servidor)"
    end

    local mensagem = table.concat({
        dados.nonce,
        dados.ok == true and "true" or "false",
        inteiroTexto(dados.expires_at) or "null",
        ts,
    }, "|")
    if not SHA2.equals(SHA2.hmac_sha256(Config.Secret, mensagem), dados.sig:lower()) then
        return nil, "assinatura inválida (resposta não veio do servidor de licenças ou a secret está errada)"
    end

    dados.ts = tonumber(ts)
    dados.expires_at = inteiroTexto(dados.expires_at) and tonumber(inteiroTexto(dados.expires_at)) or nil
    return dados
end

--- Licença confirmada pela API.
local function autorizar(dados, primeiraVez)
    local estavaValida = Auth.Valid
    Auth.Valid = true
    Auth.ExpiresAt = dados.expires_at
    falhasSeguidas = 0

    if primeiraVez or not estavaValida then
        local validade = dados.expires_at
            and ("restam " .. formatarRestante(dados.expires_at - dados.ts))
            or "licença permanente"
        logOk(("Licença autorizada (%s)."):format(validade))

        -- Evento local do servidor (não é um net event: clientes não conseguem dispará-lo).
        TriggerEvent("vauth:authorized", {
            license = Auth.License,
            expiresAt = Auth.ExpiresAt,
            resource = RESOURCE,
        })
    end
end

--- Licença recusada (ou falhas demais): derruba o resource.
local function negar(motivo)
    if encerrado then return end
    encerrado = true
    Auth.Valid = false
    logErro("Licença NÃO autorizada: " .. motivo)
    logErro("O resource será parado. Em caso de dúvida, fale com o desenvolvedor do script.")
    TriggerEvent("vauth:unauthorized", {
        license = Auth.License,
        reason = motivo,
        resource = RESOURCE,
    })
    pararResource()
end

--- Falha que não prova que a licença é inválida (API fora do ar, assinatura inválida...).
--- Tolera até Config.MaxFailures falhas seguidas.
local function registrarFalha(motivo)
    falhasSeguidas = falhasSeguidas + 1
    local maximo = tonumber(Config.MaxFailures) or 3
    logAviso(("Falha na validação (%d/%d): %s"):format(falhasSeguidas, maximo, motivo))
    if falhasSeguidas >= maximo then
        negar(("%d falhas seguidas ao validar a licença. Último erro: %s"):format(falhasSeguidas, motivo))
        return true
    end
    return false
end

--- Faz uma validação na API.
--- @param aoTerminar fun(resultado: "ok"|"negado"|"falha")
local function validar(aoTerminar, primeiraVez)
    local nonce = gerarNonce()
    local corpo = json.encode({ license = Auth.License, nonce = nonce, resource = RESOURCE })

    PerformHttpRequest(Config.ApiUrl .. "/api/validate", function(status, resposta)
        if encerrado then return end

        if not status or status == 0 or status >= 500 or status == 429 or not resposta then
            registrarFalha(("API indisponível (HTTP %s)"):format(tostring(status)))
            return aoTerminar("falha")
        end

        local dados, motivo = verificarResposta(resposta, nonce)
        if not dados then
            registrarFalha(motivo)
            return aoTerminar("falha")
        end

        if dados.ok == true then
            autorizar(dados, primeiraVez)
            return aoTerminar("ok")
        end

        -- Recusa com assinatura válida: a decisão veio mesmo do servidor de licenças.
        negar(MOTIVOS[dados.reason] or tostring(dados.message or dados.reason))
        aoTerminar("negado")
    end, "POST", corpo, { ["Content-Type"] = "application/json" })
end

--- Validação inicial (com novas tentativas) e revalidação periódica.
local function iniciarValidacao()
    local intervalo = math.floor(math.max(0.1, tonumber(Config.CheckInterval) or 5) * 60 * 1000)
    local espera = math.floor(math.max(1, tonumber(Config.RetryDelay) or ESPERA_PADRAO) * 1000)

    CreateThread(function()
        -- Inicialização: repete enquanto a API não responder, até o limite de falhas.
        local resultado
        repeat
            local pronto = false
            validar(function(r) resultado, pronto = r, true end, true)
            while not pronto and not encerrado do Wait(100) end
            if resultado == "falha" and not encerrado then
                Wait(espera)
            end
        until resultado ~= "falha" or encerrado

        -- Revalidação periódica enquanto o resource estiver rodando.
        while not encerrado do
            Wait(intervalo)
            if encerrado then break end
            local pronto = false
            validar(function() pronto = true end, false)
            while not pronto and not encerrado do Wait(100) end
        end
    end)
end

-- ---------------------------------------------------------------------------
-- Integração com outros scripts
-- ---------------------------------------------------------------------------

--[[
    Em outro resource:

        if not exports.vauth:isAuthorized() then return end

        AddEventHandler("vauth:authorized", function(info)
            -- info.license, info.expiresAt (Unix, segundos ou nil = permanente)
        end)

        AddEventHandler("vauth:unauthorized", function(info)
            -- info.license, info.reason
        end)
]]

--- Retorna true se a licença foi validada e continua válida.
exports("isAuthorized", function()
    return Auth.Valid == true
end)

-- ---------------------------------------------------------------------------
-- Inicialização
-- ---------------------------------------------------------------------------

CreateThread(function()
    local okSha, erroSha = SHA2.selftest()
    if not okSha then
        logErro("Falha no autoteste do SHA-256/HMAC: " .. tostring(erroSha))
        logErro("Confirme que o fxmanifest.lua tem  lua54 'yes'.")
        pararResource()
        return
    end

    local okConfig, motivoConfig = configValida()
    if not okConfig then
        mostrarAjudaConfig(motivoConfig)
        pararResource()
        return
    end

    local licenca, motivoLicenca = lerLicenca()
    if not licenca then
        mostrarAjudaLicenca(motivoLicenca)
        pararResource()
        return
    end

    Auth.License = licenca
    logInfo("Validando licença " .. licenca .. "...")
    iniciarValidacao()
end)
