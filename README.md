<div align="center">

# 🔐 vsAuth

**Sistema de autenticação simples em Lua para servidores FiveM**

![Status](https://img.shields.io/badge/status-stable-brightgreen?style=for-the-badge)
![Framework](https://img.shields.io/badge/framework-standalone-blue?style=for-the-badge)
![Lua](https://img.shields.io/badge/lua-5.4-2C2D72?style=for-the-badge&logo=lua&logoColor=white)
![FiveM](https://img.shields.io/badge/FiveM-compatible-F40552?style=for-the-badge)

</div>

---

## 📖 Sobre

O **vsAuth** é um sistema leve de autenticação por IP para recursos do FiveM. Ele vem como um recurso independente (startável) para facilitar os testes, e pode ser integrado a qualquer outro script.

| Informação  | Detalhe                |
| ----------- | ---------------------- |
| Framework   | Standalone             |
| Linguagem   | Lua                    |
| Versão      | Stable 🟢              |

---

## ⚙️ Instalação

1. Baixe ou clone este repositório na pasta `resources` do seu servidor.
2. Adicione a linha abaixo ao seu `server.cfg`:
   ```cfg
   ensure vsAuth
   ```
3. Reinicie o servidor.

### Integrando em outro script

Para usar a autenticação em outro recurso, copie o código de `vs-server.lua` para o lado servidor do script desejado.

---

## ⚠️ Aviso de segurança

> [!WARNING]
> Esta autenticação **não é totalmente segura** e serve como camada básica de proteção.
>
> É **altamente recomendado ofuscar o código** antes de distribuir o script. Sem ofuscação, qualquer pessoa pode abrir o arquivo e trocar o IP autorizado pelo dela.

---

## 🖼️ Preview

<div align="center">

<img src="https://user-images.githubusercontent.com/98975919/185752651-f17706ba-6683-41c2-ab4b-910181f0ad7e.png" width="85%" />
<br><br>
<img src="https://user-images.githubusercontent.com/98975919/185752661-24ef795a-f775-4004-a815-d050525ce026.png" width="85%" />
<br><br>
<img src="https://user-images.githubusercontent.com/98975919/185752668-c0baa03c-37e0-4042-b2e0-9d6675259be2.png" width="85%" />
<br><br>
<img src="https://user-images.githubusercontent.com/98975919/185752677-ad6f8f2c-2b55-40ea-a88e-219d373a5ff4.png" width="85%" />

</div>

---

## 🆘 Suporte

Encontrou um problema ou tem alguma dúvida? Fale diretamente pelo Discord: **`lu.cao`**

---

## 📬 Contato

| Canal       | Contato                                                                 |
| ----------- | ----------------------------------------------------------------------- |
| 📧 E-mail   | [contato@athiliodev.com.br](mailto:contato@athiliodev.com.br)           |
| 💬 Discord  | `lu.cao`                                                                |
| 🌐 Website  | [athiliorcv.github.io/complexo-v4](https://athiliorcv.github.io/complexo-v4/) |

---

<div align="center">

Mantido por **Lucao (AthilioDev)** · Créditos originais: **Vieira's Store**

<sub>Por favor, mantenha os créditos ao utilizar ou modificar este recurso.</sub>

</div>
