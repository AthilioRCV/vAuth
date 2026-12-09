--[[
    vAuth - SHA-256 e HMAC-SHA256 em Lua 5.4 puro
    Desenvolvido por Lucao (AthilioDev)

    Implementação baseada na especificação FIPS 180-4 (SHA-256) e na RFC 2104 (HMAC).
    Requer Lua 5.4 (inteiros de 64 bits, operadores bit a bit e string.pack).
    No fxmanifest.lua: lua54 'yes'

    Uso:
        SHA2.sha256("abc")                  --> hex (64 caracteres)
        SHA2.hmac_sha256("chave", "texto")  --> hex (64 caracteres)
        SHA2.equals(a, b)                   --> comparação em tempo constante
        SHA2.selftest()                     --> true | false, "motivo"
]]

local SHA2 = {}

local spack, sunpack, srep, schar, sbyte, sformat =
    string.pack, string.unpack, string.rep, string.char, string.byte, string.format

local MASK32 = 0xffffffff

-- Constantes K: primeiros 32 bits das partes fracionárias das raízes cúbicas dos 64 primeiros primos
local K = {
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
}

-- Valores iniciais H: primeiros 32 bits das partes fracionárias das raízes quadradas dos 8 primeiros primos
local H0 = { 0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19 }

--- Rotação à direita de 32 bits.
local function rotr(x, n)
    return ((x >> n) | (x << (32 - n))) & MASK32
end

--- Processa um bloco de 64 bytes a partir da posição `pos`.
local function processarBloco(msg, pos, H, W)
    for i = 1, 16 do
        W[i] = sunpack(">I4", msg, pos + (i - 1) * 4)
    end
    for i = 17, 64 do
        local w15, w2 = W[i - 15], W[i - 2]
        local s0 = rotr(w15, 7) ~ rotr(w15, 18) ~ (w15 >> 3)
        local s1 = rotr(w2, 17) ~ rotr(w2, 19) ~ (w2 >> 10)
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) & MASK32
    end

    local a, b, c, d, e, f, g, h = H[1], H[2], H[3], H[4], H[5], H[6], H[7], H[8]
    for i = 1, 64 do
        local S1 = rotr(e, 6) ~ rotr(e, 11) ~ rotr(e, 25)
        local ch = (e & f) ~ (~e & g)
        local t1 = (h + S1 + ch + K[i] + W[i]) & MASK32
        local S0 = rotr(a, 2) ~ rotr(a, 13) ~ rotr(a, 22)
        local maj = (a & b) ~ (a & c) ~ (b & c)
        local t2 = (S0 + maj) & MASK32
        h, g, f, e, d, c, b, a = g, f, e, (d + t1) & MASK32, c, b, a, (t1 + t2) & MASK32
    end

    H[1] = (H[1] + a) & MASK32
    H[2] = (H[2] + b) & MASK32
    H[3] = (H[3] + c) & MASK32
    H[4] = (H[4] + d) & MASK32
    H[5] = (H[5] + e) & MASK32
    H[6] = (H[6] + f) & MASK32
    H[7] = (H[7] + g) & MASK32
    H[8] = (H[8] + h) & MASK32
end

--- SHA-256 com resultado binário (32 bytes).
function SHA2.sha256_raw(msg)
    assert(type(msg) == "string", "SHA2.sha256: a mensagem deve ser uma string")

    -- Padding: 0x80, zeros até 56 mod 64, tamanho em bits (64 bits big-endian)
    local tamanho = #msg
    local zeros = (55 - tamanho) % 64
    local dados = msg .. "\128" .. srep("\0", zeros) .. spack(">I8", tamanho * 8)

    local H = { H0[1], H0[2], H0[3], H0[4], H0[5], H0[6], H0[7], H0[8] }
    local W = {}
    for pos = 1, #dados, 64 do
        processarBloco(dados, pos, H, W)
    end
    return spack(">I4I4I4I4I4I4I4I4", H[1], H[2], H[3], H[4], H[5], H[6], H[7], H[8])
end

--- Converte bytes em hexadecimal minúsculo.
function SHA2.tohex(bytes)
    return (bytes:gsub(".", function(ch)
        return sformat("%02x", sbyte(ch))
    end))
end

--- SHA-256 em hexadecimal.
function SHA2.sha256(msg)
    return SHA2.tohex(SHA2.sha256_raw(msg))
end

--- Aplica XOR de um byte em cada caractere da string.
local function xorString(s, byte)
    return (s:gsub(".", function(ch)
        return schar(sbyte(ch) ~ byte)
    end))
end

--- HMAC-SHA256 com resultado binário (RFC 2104, bloco de 64 bytes).
function SHA2.hmac_sha256_raw(chave, msg)
    assert(type(chave) == "string", "SHA2.hmac_sha256: a chave deve ser uma string")
    assert(type(msg) == "string", "SHA2.hmac_sha256: a mensagem deve ser uma string")

    if #chave > 64 then
        chave = SHA2.sha256_raw(chave)
    end
    chave = chave .. srep("\0", 64 - #chave)

    local interno = SHA2.sha256_raw(xorString(chave, 0x36) .. msg)
    return SHA2.sha256_raw(xorString(chave, 0x5c) .. interno)
end

--- HMAC-SHA256 em hexadecimal.
function SHA2.hmac_sha256(chave, msg)
    return SHA2.tohex(SHA2.hmac_sha256_raw(chave, msg))
end

--- Compara duas strings em tempo constante (evita ataques de tempo na verificação da assinatura).
function SHA2.equals(a, b)
    if type(a) ~= "string" or type(b) ~= "string" or #a ~= #b then
        return false
    end
    local diff = 0
    for i = 1, #a do
        diff = diff | (sbyte(a, i) ~ sbyte(b, i))
    end
    return diff == 0
end

--- Vetores de teste oficiais (FIPS 180-4 / NIST e RFC 4231).
SHA2.VETORES = {
    sha256 = {
        { "", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" },
        { "abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" },
        {
            "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
        },
        {
            "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu",
            "cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1",
        },
    },
    hmac = {
        -- RFC 4231, caso 1
        { srep("\x0b", 20), "Hi There", "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7" },
        -- RFC 4231, caso 2
        { "Jefe", "what do ya want for nothing?", "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843" },
        -- RFC 4231, caso 3
        { srep("\xaa", 20), srep("\xdd", 50), "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe" },
        -- RFC 4231, caso 6 (chave maior que o bloco)
        {
            srep("\xaa", 131),
            "Test Using Larger Than Block-Size Key - Hash Key First",
            "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54",
        },
    },
}

--- Confere a implementação contra os vetores oficiais.
--- @return boolean ok, string|nil motivo
function SHA2.selftest()
    for i, v in ipairs(SHA2.VETORES.sha256) do
        local obtido = SHA2.sha256(v[1])
        if obtido ~= v[2] then
            return false, sformat("SHA-256 vetor %d: esperado %s, obtido %s", i, v[2], obtido)
        end
    end
    for i, v in ipairs(SHA2.VETORES.hmac) do
        local obtido = SHA2.hmac_sha256(v[1], v[2])
        if obtido ~= v[3] then
            return false, sformat("HMAC-SHA256 vetor %d: esperado %s, obtido %s", i, v[3], obtido)
        end
    end
    return true
end

_G.SHA2 = SHA2
return SHA2
