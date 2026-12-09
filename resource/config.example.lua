--[[
    vAuth - Configuração do resource (EXEMPLO)
    Desenvolvido por Lucao (AthilioDev)

    O config.lua de verdade é gerado automaticamente pelo setup do servidor
    de licenças (server.bat / server.sh). Use este arquivo só como referência.
]]

Config = {}

-- Endereço público do servidor de licenças (sem barra no final)
Config.ApiUrl = "http://IP-DA-VPS:4000"

-- Chave compartilhada para verificar a assinatura HMAC das respostas (64 caracteres hex)
Config.Secret = "COLOQUE_AQUI_A_SECRET_GERADA_PELO_SETUP"

-- Intervalo de revalidação, em minutos
Config.CheckInterval = 5

-- Falhas de conexão seguidas toleradas antes de derrubar o resource
Config.MaxFailures = 3
