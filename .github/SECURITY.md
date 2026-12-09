# Política de Segurança

O **vsAuth** é um sistema de autenticação, e por isso a segurança é tratada como prioridade máxima neste projeto. Este documento descreve quais versões recebem correções, como reportar uma vulnerabilidade de forma responsável e o que você pode esperar de nós depois do reporte.

---

## Sumário

- [Versões suportadas](#versões-suportadas)
- [Como reportar uma vulnerabilidade](#como-reportar-uma-vulnerabilidade)
- [O que incluir no reporte](#o-que-incluir-no-reporte)
- [Processo e prazos de resposta](#processo-e-prazos-de-resposta)
- [Escopo](#escopo)
- [Limitações conhecidas](#limitações-conhecidas)
- [Boas práticas para quem usa o vsAuth](#boas-práticas-para-quem-usa-o-vsauth)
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
2. **E-mail** — envie para **contato@athiliodev.com.br** com o assunto `[SECURITY] vsAuth - <resumo curto>`.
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

- Qualquer forma de **contornar a verificação de autenticação** de maneira não documentada em [Limitações conhecidas](#limitações-conhecidas).
- **Exposição de dados sensíveis**, como URLs de webhook, endereços IP ou informações de configuração.
- **Injeção de conteúdo** nas mensagens enviadas aos webhooks.
- Falhas que permitam **execução de código** ou comportamento inesperado no servidor que executa o recurso.
- Falhas de lógica que façam um recurso **não autorizado ser executado** ou um recurso **autorizado ser bloqueado** indevidamente.

### Fora do escopo

- Vulnerabilidades no **FiveM / FXServer / CitizenFX**, no **vRP** ou em qualquer dependência de terceiros — reporte diretamente aos respectivos mantenedores.
- Vulnerabilidades no serviço externo de consulta de IP (`api.ipify.org`) ou no Discord.
- Ataques que exigem **acesso prévio de administrador** à máquina ou ao servidor do usuário.
- Engenharia social, phishing ou ataques físicos.
- Ataques de negação de serviço (DoS/DDoS) volumétricos.
- Relatórios gerados automaticamente por scanners sem uma prova de impacto real.
- As limitações descritas na seção abaixo.

---

## Limitações conhecidas

Transparência faz parte de uma política de segurança séria. O vsAuth realiza a autenticação **dentro do próprio servidor que executa o script**, comparando o IP público da máquina com um IP autorizado. Por arquitetura, isso implica:

- **Quem tem acesso ao código-fonte pode alterá-lo.** Sem ofuscação ou validação em um servidor remoto controlado pelo autor do script, a verificação pode ser removida ou modificada por quem tem o arquivo.
- **A autenticação depende de um serviço externo** (`api.ipify.org`). Indisponibilidade ou bloqueio de rede resulta em falha de autenticação.
- **Autenticação baseada em IP** não é adequada para ambientes com IP dinâmico, NAT compartilhado ou proxies.

Esses pontos são limitações de design já documentadas e **não são considerados vulnerabilidades** para fins desta política. Propostas de melhoria arquitetural são muito bem-vindas como _issues_ ou _pull requests_ comuns — veja o [guia de contribuição](CONTRIBUTING.md).

---

## Boas práticas para quem usa o vsAuth

- **Nunca publique suas URLs de webhook** em repositórios, prints, vídeos ou canais públicos. Quem tem a URL pode enviar mensagens em seu nome.
- Caso uma URL de webhook vaze, **exclua o webhook no Discord imediatamente** e crie um novo.
- **Não versione** arquivos com IPs, tokens ou webhooks reais. Use valores de exemplo (`XXXXX`, `0.0.0.0`) no repositório.
- Mantenha o recurso **sempre atualizado** com a versão mais recente do branch principal.
- Considere **ofuscar** o código distribuído e, para cenários comerciais, adotar validação em um servidor remoto sob seu controle.
- Revise o código antes de colocá-lo em produção — você é responsável pelo que executa no seu servidor.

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

Agradecemos a todos que contribuem para tornar o vsAuth mais seguro. Pesquisadores que reportarem vulnerabilidades válidas serão creditados no _Security Advisory_ correspondente, salvo se preferirem permanecer anônimos.

---

<sub>Esta política pode ser atualizada a qualquer momento. A versão vigente é sempre a publicada no branch principal deste repositório.</sub>
