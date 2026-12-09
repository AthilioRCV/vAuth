# Guia de Contribuição

Obrigado pelo interesse em contribuir com o **vsAuth**! Este guia explica como colaborar de forma eficiente, segura e alinhada aos padrões do projeto.

Por se tratar de um **sistema de autenticação**, toda contribuição passa por uma revisão cuidadosa com foco em segurança. Leia este documento por completo antes de abrir sua primeira _issue_ ou _pull request_.

---

## Sumário

- [Código de Conduta](#código-de-conduta)
- [Antes de começar](#antes-de-começar)
- [Como posso contribuir?](#como-posso-contribuir)
- [Reportando bugs](#reportando-bugs)
- [Sugerindo melhorias](#sugerindo-melhorias)
- [Configurando o ambiente de desenvolvimento](#configurando-o-ambiente-de-desenvolvimento)
- [Fluxo de desenvolvimento](#fluxo-de-desenvolvimento)
- [Padrões de código](#padrões-de-código)
- [Requisitos de segurança](#requisitos-de-segurança)
- [Padrão de commits](#padrão-de-commits)
- [Pull requests](#pull-requests)
- [Processo de revisão](#processo-de-revisão)
- [Licença das contribuições](#licença-das-contribuições)
- [Dúvidas e suporte](#dúvidas-e-suporte)

---

## Código de Conduta

Este projeto adota um [Código de Conduta](CODE_OF_CONDUCT.md). Ao participar, você concorda em segui-lo. Comportamentos inaceitáveis devem ser reportados para **contato@athiliodev.com.br**.

---

## Antes de começar

> [!CAUTION]
> **Encontrou uma vulnerabilidade de segurança?** Não abra uma _issue_ nem um _pull request_ público. Siga as instruções da [Política de Segurança](SECURITY.md).

- Procure nas [_issues_ existentes](../../issues) para evitar duplicidade.
- Para mudanças grandes (nova arquitetura, novo método de autenticação, alteração de comportamento padrão), **abra uma _issue_ para discussão antes de escrever código**. Isso evita retrabalho e garante alinhamento com a direção do projeto.
- Mudanças pequenas e pontuais (correção de digitação, documentação, bugs óbvios) podem ir direto para _pull request_.

---

## Como posso contribuir?

| Tipo de contribuição       | Onde                                                  |
| -------------------------- | ----------------------------------------------------- |
| Reportar um bug            | _Issue_ com o rótulo `bug`                            |
| Sugerir uma funcionalidade | _Issue_ com o rótulo `enhancement`                    |
| Melhorar a documentação    | _Pull request_ direto                                 |
| Corrigir um bug            | _Pull request_ referenciando a _issue_                |
| Reportar uma vulnerabilidade | **Canal privado** — veja [SECURITY.md](SECURITY.md) |

---

## Reportando bugs

Um bom reporte de bug permite reproduzir o problema rapidamente. Inclua:

- **Título claro e objetivo** (ex.: `Webhook de falha não é enviado quando a API de IP retorna 5xx`).
- **Versão** do vsAuth (commit ou release).
- **Ambiente**: versão do artefato do FXServer, sistema operacional, framework utilizado (standalone, vRP etc.).
- **Passos para reproduzir**, numerados.
- **Comportamento esperado** e **comportamento observado**.
- **Logs do console** relevantes.

> [!WARNING]
> **Remova dados sensíveis antes de publicar.** Substitua URLs de webhook, endereços IP reais, tokens e nomes de usuário por valores fictícios (`XXXXX`, `0.0.0.0`). _Issues_ contendo credenciais expostas serão editadas ou removidas.

---

## Sugerindo melhorias

Ao sugerir uma funcionalidade, descreva:

- **O problema** que ela resolve — não apenas a solução proposta.
- **A solução sugerida** e alternativas consideradas.
- **Impacto em segurança**: a mudança amplia a superfície de ataque? Adiciona dependências externas? Altera o comportamento em caso de falha?
- **Compatibilidade**: a mudança quebra configurações existentes?

---

## Configurando o ambiente de desenvolvimento

### Pré-requisitos

- [FXServer](https://docs.fivem.net/docs/server-manual/setting-up-a-server/) com artefato recente;
- Editor com suporte a Lua (recomendado: VS Code com a extensão [Lua by sumneko](https://marketplace.visualstudio.com/items?itemName=sumneko.lua));
- Git.

### Passo a passo

1. Faça um **fork** do repositório.
2. Clone o seu fork:

   ```bash
   git clone https://github.com/<seu-usuario>/vAuth.git
   cd vAuth
   ```

3. Adicione o repositório original como `upstream`:

   ```bash
   git remote add upstream https://github.com/<usuario-original>/vAuth.git
   ```

4. Copie a pasta do recurso para `resources/` do seu servidor **de testes** e adicione `ensure <nome-do-recurso>` ao `server.cfg`.
5. Configure **webhooks de teste** em um servidor do Discord próprio. **Nunca utilize webhooks ou IPs de produção durante o desenvolvimento.**

---

## Fluxo de desenvolvimento

1. Sincronize seu fork com o `upstream`:

   ```bash
   git fetch upstream
   git checkout main
   git merge upstream/main
   ```

2. Crie um branch descritivo a partir do `main`:

   | Prefixo     | Uso                                   | Exemplo                          |
   | ----------- | ------------------------------------- | -------------------------------- |
   | `feat/`     | Nova funcionalidade                   | `feat/retry-ip-lookup`           |
   | `fix/`      | Correção de bug                       | `fix/undefined-webhook-variable` |
   | `docs/`     | Documentação                          | `docs/config-examples`           |
   | `refactor/` | Refatoração sem mudança de comportamento | `refactor/extract-config`     |
   | `security/` | Endurecimento de segurança (não divulgado) | `security/sanitize-webhook-payload` |

3. Faça commits pequenos e atômicos seguindo o [padrão de commits](#padrão-de-commits).
4. Teste suas alterações em um servidor local (veja [checklist de testes](#checklist-de-testes)).
5. Envie o branch para o seu fork e abra um _pull request_ para o `main`.

---

## Padrões de código

### Estilo

- **Indentação:** 4 espaços (sem tabs).
- **Nomes:**
  - `camelCase` para variáveis locais e funções locais;
  - `PascalCase` para funções globais e de módulo;
  - `UPPER_SNAKE_CASE` para constantes de configuração.
- **Escopo:** use `local` sempre que possível. Variáveis globais devem ser evitadas e justificadas.
- **Strings:** prefira aspas duplas (`"texto"`), mantendo consistência no arquivo.
- **Comentários:** explique o **porquê**, não o **o quê**. Comentários de configuração voltados ao usuário final devem estar em português.
- **Mensagens de console:** mantenha o padrão `^<cor>[nome_do_recurso] Mensagem`.

### Boas práticas

- Verifique **todos** os retornos de `PerformHttpRequest` (código de status, corpo vazio, `nil`).
- Não dependa de variáveis não declaradas — erros de digitação em nomes de variáveis em Lua resultam em `nil` silencioso e podem quebrar a lógica de autenticação.
- Mantenha as configurações centralizadas no topo do arquivo ou em um arquivo de configuração dedicado.
- Não adicione dependências de frameworks (vRP, ESX, QBCore etc.) ao núcleo da autenticação: o projeto é **standalone**.

---

## Requisitos de segurança

Toda contribuição que toque a lógica de autenticação deve respeitar os princípios abaixo. _Pull requests_ que os violem não serão aceitos.

1. **Falhar de forma segura (_fail closed_).** Qualquer erro, _timeout_, resposta inesperada ou exceção deve resultar em **autenticação negada**, nunca concedida.
2. **Nenhum segredo no repositório.** Webhooks, IPs reais, tokens, chaves de API e similares nunca devem ser commitados — nem em exemplos, testes ou histórico. Use placeholders (`XXXXX`, `0.0.0.0`).
3. **Nenhum vazamento em logs.** Mensagens de console e de webhook não devem expor configurações sensíveis além do estritamente necessário.
4. **Validação de entrada.** Todo dado vindo de fontes externas (respostas HTTP, convars, arquivos) deve ser validado antes de ser usado ou concatenado em mensagens.
5. **Dependências externas mínimas.** Novos serviços de terceiros devem ser justificados na descrição do PR, incluindo o comportamento em caso de indisponibilidade.
6. **Sem backdoors.** Nenhum mecanismo de bypass, chave mestra ou modo de depuração que desative a autenticação pode ser incluído, mesmo que desativado por padrão.
7. **Sem código ofuscado.** Contribuições devem ser enviadas em código-fonte legível e auditável.

Caso perceba, durante o desenvolvimento, que uma correção envolve uma vulnerabilidade ainda não divulgada, **interrompa e siga a [Política de Segurança](SECURITY.md)** antes de abrir qualquer PR público.

---

## Padrão de commits

Este projeto segue a especificação [Conventional Commits](https://www.conventionalcommits.org/pt-br/v1.0.0/):

```
<tipo>(<escopo opcional>): <descrição no imperativo>

[corpo opcional]

[rodapé opcional]
```

| Tipo       | Quando usar                                              |
| ---------- | -------------------------------------------------------- |
| `feat`     | Nova funcionalidade                                      |
| `fix`      | Correção de bug                                          |
| `security` | Correção ou endurecimento de segurança                   |
| `docs`     | Apenas documentação                                      |
| `refactor` | Mudança de código que não altera comportamento           |
| `perf`     | Melhoria de desempenho                                   |
| `chore`    | Manutenção, configuração, tarefas auxiliares             |

**Exemplos:**

```
fix(auth): corrigir nome da variável do webhook de sucesso
feat(auth): adicionar nova tentativa na consulta de IP
security(webhook): sanitizar IP recebido antes de enviar ao Discord
docs(readme): documentar opções de configuração
```

Mudanças que quebram compatibilidade devem incluir `!` após o tipo e um rodapé `BREAKING CHANGE:` descrevendo a migração necessária.

---

## Pull requests

### Checklist antes de abrir o PR

- [ ] O branch está atualizado com o `main` do `upstream`.
- [ ] O código segue os [padrões de código](#padrões-de-código).
- [ ] Os [requisitos de segurança](#requisitos-de-segurança) foram respeitados.
- [ ] **Nenhum** webhook, IP real, token ou credencial foi incluído (revise também o histórico de commits).
- [ ] As alterações foram testadas em um servidor local.
- [ ] A documentação (README, comentários de configuração) foi atualizada, se necessário.
- [ ] Os commits seguem o padrão Conventional Commits.

### Checklist de testes

Para mudanças na lógica de autenticação, valide no mínimo os cenários abaixo e descreva os resultados no PR:

- [ ] **IP autorizado** → recurso inicia e o webhook de sucesso é enviado.
- [ ] **IP não autorizado** → recurso é bloqueado e o webhook de falha é enviado.
- [ ] **Falha na consulta de IP** (sem rede / API indisponível) → recurso é bloqueado e o webhook de _timeout_ é enviado.
- [ ] **Webhook vazio ou inválido** → nenhum erro de execução no console.
- [ ] **Nenhum erro de Lua** (`attempt to ... a nil value`) no console em qualquer cenário.

### Descrição do PR

Use a seguinte estrutura:

```markdown
## Descrição
O que foi alterado e por quê.

## Issue relacionada
Closes #<número>

## Tipo de mudança
- [ ] Correção de bug
- [ ] Nova funcionalidade
- [ ] Mudança que quebra compatibilidade
- [ ] Documentação

## Impacto em segurança
Descreva se a mudança afeta a lógica de autenticação, o tratamento de falhas ou dados sensíveis.

## Como foi testado
Ambiente, cenários e resultados.
```

---

## Processo de revisão

1. Um mantenedor fará a revisão do PR, com atenção especial a mudanças na lógica de autenticação.
2. Podem ser solicitados ajustes. Responda aos comentários e envie novos commits no mesmo branch.
3. PRs que alteram a lógica de autenticação exigem **teste manual pelo mantenedor** antes do merge.
4. Após aprovação, o PR será integrado via _squash merge_, mantendo o histórico do `main` limpo.
5. PRs sem atividade por **30 dias** após uma solicitação de ajuste poderão ser fechados.

---

## Licença das contribuições

Este projeto é distribuído sob a licença **[GNU Affero General Public License v3.0](../LICENSE)** (AGPL-3.0).

Ao enviar uma contribuição, você declara que:

- É o autor original do código ou possui o direito de submetê-lo;
- Concorda que sua contribuição seja licenciada sob os mesmos termos da AGPL-3.0;
- A contribuição não contém código de terceiros com licença incompatível.

---

## Dúvidas e suporte

- **Discord:** `lu.cao`
- **E-mail:** contato@athiliodev.com.br

Obrigado por ajudar a tornar o vsAuth melhor e mais seguro! 🔐
