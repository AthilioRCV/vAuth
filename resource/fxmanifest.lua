--[[
    vAuth - Resource de validação de licença
    Desenvolvido por Lucao (AthilioDev)
]]

fx_version 'cerulean'
game 'gta5'
lua54 'yes'

name 'vauth'
author 'Lucao (AthilioDev)'
description 'Validação de licença assinada (HMAC-SHA256) para scripts FiveM'
version '2.0.0'

server_scripts {
    'config.lua',
    'sha2.lua',
    'server.lua',
}
