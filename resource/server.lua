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
-- Inicialização
-- ---------------------------------------------------------------------------

CreateThread(function()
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
    logInfo("Licença carregada: " .. licenca)
end)
