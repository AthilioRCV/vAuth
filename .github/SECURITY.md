# Política de Segurança

O **vAuth** é um sistema de autenticação, e por isso a segurança é tratada como prioridade máxima neste projeto. Este documento descreve quais versões recebem correções, como reportar uma vulnerabilidade de forma responsável e o que você pode esperar de nós depois do reporte.

---

## Sumário

- [Versões suportadas](#versões-suportadas)
- [Como reportar uma vulnerabilidade](#como-reportar-uma-vulnerabilidade)
- [O que incluir no reporte](#o-que-incluir-no-reporte)
- [Processo e prazos de resposta](#processo-e-prazos-de-resposta)
- [Escopo](#escopo)
- [Limitações conhecidas](#limitações-conhecidas)
- [Boas práticas para quem usa o vAuth](#boas-práticas-para-quem-usa-o-vsauth)
- [Divulgação coordenada](#divulgação-coordenada)
- [Porto seguro (Safe Harbor)](#porto-seguro-safe-harbor)
- [Reconhecimentos](#reconhecimentos)

---

## Versões suportadas

Apenas a versão mais recente publicada no branch principal recebe correções de segurança. Versões antigas não recebem patches retroativos; a recomendação é sempre atualizar.

| Versão                      | Suportada          |
| --------------------------- | ------------------ |
| `main` (Stable, mais recente) | :white_check_mark: |
| Versões anteriores          | :x:                |

---

## Como reportar uma vulnerabilidade

> [!IMPORTANT]
> **Nunca abra uma _issue_ pública, _pull request_ ou discussão para reportar uma vulnerabilidade.** Divulgar uma falha antes da correção coloca em risco todos os servidores que usam o projeto.

Use um dos canais privados abaixo, em ordem de preferência:

1. **GitHub Private Vulnerability Reporting** — na aba **Security** deste repositório, clique em **Report a vulnerability**. É o canal preferencial, pois mantém todo o histórico em um ambiente privado e auditável.
2. **E-mail** — envie para **contato@athiliodev.com.br** com o assunto `[SECURITY] vAuth - <resumo curto>`.
3. **Discord** — mensagem direta para **lu.cao**, apenas para solicitar um canal seguro. Não envie detalhes técnicos da falha pelo Discord.

Se não receber confirmação dentro do prazo indicado abaixo, envie um novo contato pelo outro canal mencionando o reporte original.

---

## O que incluir no reporte

Quanto mais completo o reporte, mais rápida será a triagem. Sempre que possível, inclua:

- **Tipo de vulnerabilidade** (ex.: bypass de autenticação, vazamento de webhook, injeção, negação de serviço).
- **Arquivo(s) e linha(s) afetados**, com referência ao commit ou versão.
- **Pré-requisitos e configuração** necessários para reproduzir (versão do FXServer, artefato, framework, sistema operacional).
- **Passo a passo para reprodução**, o mais objetivo possível.
- **Prova de conceito (PoC)**, se houver — mantenha-a mínima e não destrutiva.
- **Impacto estimado**: o que um atacante consegue fazer explorando a falha.
- **Sugestão de correção**, se você tiver uma.
- **Como deseja ser creditado** (nome, apelido, link) ou se prefere permanecer anônimo.

---

## Processo e prazos de resposta

| Etapa                                   | Prazo alvo                       |
| --------------------------------------- | -------------------------------- |
| Confirmação de recebimento              | até **72 horas**                 |
| Triagem inicial e classificação         | até **7 dias**                   |
| Atualizações de status ao pesquisador   | no mínimo a cada **14 dias**     |
| Correção de falhas críticas/altas       | até **30 dias** após confirmação |
| Correção de falhas médias/baixas        | até **90 dias** após confirmação |

Os prazos são metas de boa-fé de um projeto mantido de forma independente e podem variar conforme a complexidade do problema. Você será informado caso algum prazo precise ser estendido.

**Fluxo de tratamento:**

1. **Recebimento** — o reporte é confirmado e registrado de forma privada.
2. **Triagem** — a falha é reproduzida e classificada por severidade usando o [CVSS v3.1](https://www.first.org/cvss/v3.1/specification-document) como referência.
3. **Correção** — o patch é desenvolvido e validado em um ambiente privado.
4. **Release** — a correção é publicada junto com um _Security Advisory_ no GitHub.
5. **Divulgação** — os detalhes técnicos são publicados após os usuários terem tempo razoável para atualizar.

---

## Escopo

### Dentro do escopo

**Servidor de licenças (`server/`)**

- **Forjar uma resposta aceita pelo resource sem conhecer a secret**: falhas no HMAC-SHA256, no nonce ou na verificação do `ts`.
- **Contornar o vínculo de IP**: validar uma licença a partir de um IP diferente do vinculado sem `trustProxy` ativo.
- **Acessar o painel ou as rotas `/api/admin/*` sem a senha**: bypass de login, falsificação ou reaproveitamento de sessão, CSRF ou fixação de sessão.
- **XSS no painel**, por exemplo por notas de licença, nomes de resource ou campos de log.
- **Injeção de SQL** ou qualquer forma de ler ou alterar o banco sem autenticação.
- **Exposição da secret, do hash da senha ou do `config.json`** por alguma rota, log ou mensagem de erro.
- **Contornar o rate limit** da validação ou do login.
- **Injeção de conteúdo** nas mensagens enviadas ao webhook do Discord (menções, formatação, links).
- Falhas que permitam **execução de código** ou derrubem o servidor com poucas requisições.

**Resource (`resource/`)**

- Falhas no **SHA-256/HMAC em Lua** (`sha2.lua`) que façam assinaturas inválidas serem aceitas.
- Falhas de lógica que façam uma licença **recusada ser aceita**, ou uma licença **válida ser recusada**, sem alterar os arquivos do resource.

### Fora do escopo

- Vulnerabilidades no **FiveM / FXServer / CitizenFX**, no **Node.js**, no **Express** ou em qualquer dependência de terceiros — reporte diretamente aos respectivos mantenedores.
- Vulnerabilidades no Discord.
- Ataques que exigem **acesso prévio de administrador** à VPS do servidor de licenças ou à máquina do usuário.
- Ataques que dependem de **alterar os arquivos do resource** ou de **extrair a secret do `config.lua`** na máquina onde o resource roda (veja [Limitações conhecidas](#limitações-conhecidas)).
- Falsificação de IP via `X-Forwarded-For` quando o administrador ativou `trustProxy` sem um proxy reverso confiável.
- Engenharia social, phishing ou ataques físicos.
- Ataques de negação de serviço (DoS/DDoS) volumétricos.
- Relatórios gerados automaticamente por scanners sem uma prova de impacto real.
- As limitações descritas na seção abaixo.

---

## Limitações conhecidas

Transparência faz parte de uma política de segurança séria. No vAuth, o servidor de licenças roda na VPS do desenvolvedor, mas o resource que faz a checagem roda **na máquina do cliente**. Por arquitetura, isso implica:

- **Quem tem os arquivos do resource pode remover a checagem.** A validação pode ser apagada, o export `isAuthorized` pode ser trocado por `return true` ou o resource `vauth` pode ser substituído por um falso. Ofuscação e escrow só dificultam.
- **A secret fica no `config.lua` do resource.** O HMAC-SHA256 é simétrico: quem extrair a secret e apontar o `Config.ApiUrl` para um servidor próprio consegue gerar respostas aceitas. A assinatura protege contra **terceiros** (rede, DNS, proxy), não contra o dono dos arquivos.
- **O vínculo é por IP.** Servidores com IP dinâmico precisam de `/reset-ip` a cada troca. Dois servidores atrás do mesmo IP (NAT) compartilham o vínculo.
- **O resource depende do relógio local.** Uma diferença maior que 60 segundos entre o relógio do FiveM e o da API faz as respostas serem rejeitadas.
- **A API fora do ar derruba os resources** depois de `Config.MaxFailures` falhas seguidas (padrão 3, cerca de 15 minutos com o intervalo padrão).

Esses pontos são limitações de design já documentadas e **não são considerados vulnerabilidades** para fins desta política. O que o sistema **protege**: compartilhamento de licença e de IP, falsificação de resposta por terceiros e uso depois de expirar ou ser bloqueada. Propostas de melhoria arquitetural, como assinatura assimétrica (Ed25519), são muito bem-vindas como _issues_ ou _pull requests_ comuns — veja o [guia de contribuição](CONTRIBUTING.md).

---

## Boas práticas para quem usa o vAuth

**No servidor de licenças**

- **Proteja o `server/data/`.** O `config.json` tem a secret e o hash da senha, e o `vauth.db` tem todas as licenças. Nunca versione, compartilhe ou exponha essa pasta, e faça backup do banco.
- Use uma **senha forte** no painel (o setup exige no mínimo 8 caracteres; prefira 16 ou mais).
- Coloque a API atrás de **HTTPS** (Nginx, Caddy ou Cloudflare Tunnel). Ative `trustProxy` **somente** nesse cenário, com o proxy sobrescrevendo o `X-Forwarded-For`.
- Libere no firewall **apenas a porta da API**.
- Se a secret vazar, rode o setup de novo (`npm run setup`) para gerar outra e distribua o novo `config.lua`.

**No resource e na distribuição**

- **Nunca publique suas URLs de webhook** em repositórios, prints, vídeos ou canais públicos. Caso uma vaze, **exclua o webhook no Discord imediatamente** e crie um novo.
- **Não versione** o `config.lua` nem o `license.json` reais. O repositório só traz os modelos `config.example.lua` e `license.example.json`.
- Embuta a validação **dentro** do script que você vende e considere o **Asset Escrow do Cfx.re** para produtos comerciais.
- Use **uma secret por produto**, rodando uma instância do servidor de licenças para cada um, para limitar o impacto se uma delas vazar.
- Mantenha o projeto **sempre atualizado** com a versão mais recente do branch principal e revise o código antes de colocá-lo em produção.

---

## Divulgação coordenada

Este projeto segue o modelo de **divulgação coordenada** (_Coordinated Vulnerability Disclosure_). Pedimos que:

- Você nos dê um prazo razoável para corrigir a falha antes de qualquer divulgação pública — por padrão, **90 dias** a partir do reporte ou até a publicação da correção, o que ocorrer primeiro.
- Detalhes técnicos e provas de conceito sejam publicados somente após a liberação da correção, em comum acordo com os mantenedores.

---

## Porto seguro (Safe Harbor)

Pesquisas de segurança conduzidas de **boa-fé** e de acordo com esta política são consideradas autorizadas. Não tomaremos medidas legais contra pesquisadores que:

- Façam um esforço genuíno para evitar violação de privacidade, destruição de dados e interrupção de serviços de terceiros;
- Testem **apenas em ambientes próprios** — nunca em servidores de outras pessoas sem autorização expressa;
- Não explorem a falha além do mínimo necessário para comprovar sua existência;
- Reportem a vulnerabilidade de forma privada e respeitem o prazo de divulgação coordenada.

---

## Reconhecimentos

Agradecemos a todos que contribuem para tornar o vAuth mais seguro. Pesquisadores que reportarem vulnerabilidades válidas serão creditados no _Security Advisory_ correspondente, salvo se preferirem permanecer anônimos.

---

<sub>Esta política pode ser atualizada a qualquer momento. A versão vigente é sempre a publicada no branch principal deste repositório.</sub>
