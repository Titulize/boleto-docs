---
title: 'Task 14: Telas de acesso'
---

# Task 14: Telas de acesso

- **Situação:** Concluída
- **Início:** 2026-12-16
- **Última atualização:** 2026-12-16
- **Repositórios:** `boleto-frontend`, `boleto-docs`

## Objetivo

Entregar as telas de acesso do painel: esqueci minha senha, definir e redefinir senha pelos links dos e-mails, login com erros por código, guards por permissão, menu por perfil, sessão com refresh único e logout. A entrega B, que veio de um erro do usuário ao subir o Compose, protege o `docker compose up` contra caminho de build dentro de `.worktrees`.

## Entregue

### Entrega A: telas de acesso (`boleto-frontend`, PR #3, squash `8085125`)

- `/esqueci-senha`: mostra sempre o mesmo texto, exista ou não o e-mail. Só 429 e 503 viram erro, e o 429 mostra o tempo do `Retry-After`.
- `/definir-senha` (convite) e `/redefinir-senha` (recuperação): leem o token de `#token=`, apagam o fragmento da URL e do histórico e o mantêm só na memória. Sucesso leva a `/entrar?motivo=senha-definida` ou `senha-redefinida`, sem login automático. Política de senha visível, `SENHA_FRACA` mantém o formulário e `TOKEN_SENHA_INVALIDO` mostra o estado de link inválido ([ADR 0084](../adr/0084-token-de-link-no-fragmento-e-sem-login-automatico.md)).
- `/entrar`: erros por código (`CREDENCIAIS_INVALIDAS`, `LIMITE_EXCEDIDO` com `Retry-After`, `SERVIDOR_INDISPONIVEL`), retorno à rota só para `/painel`, avisos fixos por `?motivo=`, foco e `role="alert"` ou `role="status"` ([ADR 0087](../adr/0087-retorno-seguro-e-erros-por-codigo-nas-telas-de-acesso.md)).
- `Referrer-Policy: no-referrer` nas quatro rotas de acesso (nginx) e exclusão delas no `robots.txt`.
- Guards: `exigePermissao('TELA', 'ACAO')` declara a permissão da rota, e rota sem declaração nega ([ADR 0085](../adr/0085-permissao-declarada-na-rota-e-menu-por-perfil.md)).
- Menu por perfil (só o que `/menu` devolve) e barra superior com usuário, empresa efetiva e aviso da empresa de origem.
- Logout (`POST /auth/logout`, com saída local se a API falhar).
- Interceptor de refresh: qualquer 401 autenticado dispara uma única renovação para as chamadas em paralelo. `REFRESH_REUTILIZADO` leva a `/entrar?motivo=sessao-revogada`. Falha comum, como a meia-noite, leva a `?motivo=sessao-expirada` ([ADR 0086](../adr/0086-renovacao-unica-e-fim-de-sessao-no-frontend.md)).
- Demonstração real com backend, banco e Mailpit, fora da CI ([ADR 0088](../adr/0088-demo-real-fora-da-ci.md)).
- Nenhuma mudança no backend, nas migrações nem no `versions.toml`. Nenhuma dependência nova.

### Entrega B: recusa de `.worktrees` no Compose (`boleto-docs`, PR #28, squash `08f38b0`)

- Serviço `guarda-worktree` no `docker-compose.yml` (`docker/guarda-worktree.sh`): `flyway`, `backend` e `frontend` só iniciam se nenhum `*_CONTEXT` contiver `.worktrees`. `BOLETO_PERMITIR_WORKTREE=1` libera.
- `bootstrap compose-env` (`.sh` e `.ps1`), também no `doctor`: mostra `*_CONTEXT`, `COMPOSE_*` e `*_PORT` do terminal e avisa para `.worktrees`, pasta inexistente e liberação ativa. Nunca falha.
- [ADR 0083](../adr/0083-recusa-de-worktree-no-compose.md), guia [Compose de desenvolvimento](../guias/compose-dev.md#caminho-de-build-dentro-de-worktrees), `ambiente-do-dev.md`, README e CI.
- **Limite assumido:** o Compose constrói todas as imagens antes de iniciar containers, e a interpolação não compara texto. O guarda só recusa um worktree que ainda existe. Para o worktree apagado o erro continua o do Docker (`unable to prepare context`), e o diagnóstico é o `bootstrap compose-env`.
- Sem mudança em `versions.toml` e sem tag.

### Documentação deste registro (`boleto-docs`)

- [ADR 0084](../adr/0084-token-de-link-no-fragmento-e-sem-login-automatico.md) a [0088](../adr/0088-demo-real-fora-da-ci.md).
- Guia [Convite e senha](../guias/convite-e-senha.md): fluxo ponta a ponta pelo navegador, tokens no fragmento e o que cada tela mostra.
- [Frontend](../arquitetura/frontend.md): rotas, guards, como declarar a permissão de uma rota nova, barra e menu, interceptor, sessão e meia-noite.
- [Autenticação](../arquitetura/autenticacao.md) e [Compose de desenvolvimento](../guias/compose-dev.md) (demonstração com imagens `:task14` e correção de um título colado ao parágrafo anterior).

## Verificação

| O quê | Como | Resultado |
|---|---|---|
| Demonstração real | `pwsh -NoProfile -File demo-a3.ps1 -Acao subir`, depois `-Acao testar` (`npx playwright test e2e/real.spec.ts e2e/acesso-real.spec.ts`, `E2E_REAL=1`) e `-Acao derrubar`, no projeto `boleto-task14` | 4 passaram (7,1 s) |
| Vitest | `npm test` | 129 testes, 22 arquivos |
| Cobertura | `npm run test:cobertura` | 95,59% das linhas em `core` e `layout` (mínimo 80%) |
| E2E contra a imagem | `npm run e2e` | 58 passaram |
| Lighthouse da landing | `npm run lighthouse` | 1,00 nas quatro categorias |
| Lint, formato, cliente, build, imagem | `npm run lint`, `npm run format:check`, `npm run api:verificar`, `npm run build`, `docker build` e `scripts/validar-imagem.sh` | ok |
| Sincronização de versões | `node .platform/sync-versions.mjs check --remote` | ok |
| CI do `boleto-frontend` | PR #3 (run `49886019385`): Conventional Commits, Versões/lint/cliente/testes/build, Imagem/E2E/Lighthouse. `main` (run `49886813500`) | verde (o primeiro run do PR, `49884646171`, falhou: ver falhas) |
| CI do `boleto-docs`, entrega B | PR #28: CI (Bootstrap Linux, Bootstrap Windows PowerShell 5.1, Compose de desenvolvimento Linux, Conventional Commits, Validar `versions.toml` e testes) e Documentação (Build do site; publicação no Pages pulada). `main` `08f38b0`: CI `49872428442` e Documentação `49872428411` | verde |
| Verificação local da entrega B | `npm run validate`, `npm run sync:check`, `npm test` (79 passaram), ShellCheck, `compose-env` 7/7 no Linux e no PowerShell 7 e 5.1, `docker compose config -q`, guarda via Compose (0, 1, 0), build do site | ok |
| Isolamento da demonstração | `docker ps -a`, volumes e redes depois do `derrubar` | nenhum container, volume ou rede `boleto-task14`. O `boleto-dev` seguiu no ar |

### Demonstração (2026-12-16)

O roteiro, em `boleto-task14` (portas 15432, 16379, 11025, 18025, 18080 e 14200, imagens `:task14`):

1. O administrador de desenvolvimento cria o perfil "Consulta" com só `PAINEL:VISUALIZAR` e `PERFIS:VISUALIZAR` e convida "Carla Convidada" por API.
2. O teste lê o e-mail na API do Mailpit, extrai o link `.../definir-senha#token=...` e o abre. A tela apaga o token da URL e Carla define a senha.
3. Carla entra e vê só "Painel" e "Perfis de acesso". `/painel/tela/usuarios` leva a `/sem-acesso`, e `GET /api/usuarios` com o token dela dá 403.
4. Sair volta a `/entrar` e o painel volta a pedir login.
5. Esqueci minha senha dá o mesmo texto para e-mail existente e inexistente, e o inexistente recebe 0 e-mails. O link de redefinição funciona, a senha antiga é recusada e o link usado de novo mostra o erro.

| Captura | Mostra |
|---|---|
| ![Definir senha](./img/task-14/01-definir-senha.png) | Tela do link do convite, com a política de senha |
| ![Senha definida](./img/task-14/02-senha-definida-entrar.png) | `/entrar` com a mensagem de senha definida |
| ![Menu do perfil](./img/task-14/03-painel-menu-do-perfil.png) | Painel com só "Painel" e "Perfis de acesso" e a barra com a empresa |
| ![Sem acesso](./img/task-14/04-sem-acesso.png) | 403 na rota de usuários |
| ![Depois de sair](./img/task-14/05-depois-de-sair.png) | `/entrar` depois do sair |
| ![Esqueci minha senha](./img/task-14/06-esqueci-senha-neutra.png) | Resposta neutra |
| ![Senha redefinida](./img/task-14/07-senha-redefinida-entrar.png) | `/entrar` depois da redefinição |
| ![Link usado](./img/task-14/08-link-ja-usado.png) | Erro ao reusar o link |

As capturas usam e-mails `@exemplo.test`, senhas mascaradas e nenhum token. A captura do Mailpit não foi publicada porque o corpo do e-mail traz o link com o token.

### O que não foi verificado

- Os testes `@real` não rodam na CI (ADR 0088): só a demonstração local os cobre.
- Navegadores além do Chromium.
- A porta 4200 do `boleto-dev` do usuário: a demonstração usou outras portas.
- O nome da empresa na barra com perfis que têm `EMPRESA_GESTORA:VISUALIZAR`: a demonstração mostrou o texto de contingência (`Empresa 00000000`) para o perfil "Consulta".
- A CI do PR de documentação deste registro: conferida na integração.

## Falhas e correções

Todas as falhas da tarefa, inclusive as corrigidas.

**Entrega A, telas de acesso**

- Vitest, 6 testes falharam com o `ErroApi` do próprio mock. `mockRejectedValue` cria a promessa rejeitada na hora e o Vitest 5 a registra como erro não tratado antes de o componente usá-la. Corrigido com o helper `falhar` (`mockImplementation` com `throw`) nos specs novos e no `entrar.spec.ts`.
- Vitest, dois testes estavam errados de início: uma sequência de emojis consecutivos que a regra do backend trata como sequência simples, e o `href` do `RouterLink`, que não existe com o Router simulado. Corrigidos os testes, não o código.
- O hook commitlint recusou `docs(acesso): README ...` por `subject-case`. A mensagem foi refeita em minúsculas.
- Nos E2E com `ng serve`, 5 testes falharam por conferirem cabeçalhos do nginx que o `ng serve` não serve. Depois o E2E contra a imagem passou com 58 testes.
- O ambiente do agente bloqueou subir o container em segundo plano e o `ng serve` em segundo plano. O `ng serve` rodou dentro de um `pwsh -NoProfile -File` que o encerra.
- Demonstração real, o teste novo falhou com 409: os dois testes de `acesso-real.spec.ts` criavam o perfil "Consulta" mais o identificador da execução com o mesmo nome. Corrigido com um sufixo por teste.
- Demonstração real, timeout em `Sair`: o teste fazia um segundo login por API com o mesmo usuário antes de sair, o que encerrou a sessão do navegador. A checagem do 403 da API passou para depois do logout. Na primeira execução o mesmo código tinha passado, então a corrida existia desde o início.
- Um replace meu deixou `\n` literal e uma linha quebrada em `acesso-real.spec.ts`. O Prettier acusou `SyntaxError` e foi corrigido antes do commit.
- CI do PR #3, run `49884646171`, job "Imagem, E2E (Playwright) e Lighthouse" falhou, também no retry. O teste "o token sai da URL e do histórico..." de `e2e/acesso.spec.ts` expirou no `fill` de "Nova senha". Depois de `goBack` e `goForward` a tela já estava em `/definir-senha` sem token (estado de link inválido, sem formulário), e o `page.goto` seguinte só mudava o hash, uma navegação no mesmo documento. Corrigido no teste com `page.goto('/')` antes de reabrir o link. Passou 3 vezes seguidas contra `ng serve` na porta 4311, e o run `49886019385` ficou verde.

**Entrega B, recusa de `.worktrees`**

- Falha original do usuário: `docker compose up -d --build` com `unable to prepare context: path "...\boleto-frontend\.worktrees\task-13-cobertura" not found`. A causa foi `FRONTEND_CONTEXT` esquecida no terminal de um agente. Num terminal limpo funcionou.
- Limite descoberto no desenho: o guarda não recusa um worktree apagado (ver a entrega B).
- Na demonstração local, `up -d --no-build` com as portas padrão colidiu com o `boleto-dev` (`port is already allocated` em 5432). Nada do `boleto-dev` foi alterado: o projeto `boleto-t14b` foi removido com `down -v`. Sempre troque as portas nos testes.
- Os testes de `sh` do `npm test` são pulados quando não há `sh` no `PATH` (PowerShell no Windows sem Git Bash). Rodam na CI Linux. Localmente foram rodados com o `sh` do Git Bash.
- O PR #28 não teve falha de CI.

**Documentação (este registro)**
- O primeiro build do site no Docker falhou: `<execucao>` escrito fora de crase num arquivo MDX foi lido como tag JSX. Corrigido na mesma branch, com o texto entre crases, e o build seguinte passou.

**Observações das revisões**

- A mensagem do commit `e0e96e7` (do `boleto-frontend`) não registra o resultado do commitlint. A CI valida as mensagens do PR e o hook `commit-msg` roda em cada commit.
- Existia a imagem `boleto-frontend:task14-a2`, de outra etapa e fora do projeto da demonstração.

## Decisões e desvios do plano

- [ADR 0083](../adr/0083-recusa-de-worktree-no-compose.md) (entrega B) e [ADR 0084](../adr/0084-token-de-link-no-fragmento-e-sem-login-automatico.md) a [0088](../adr/0088-demo-real-fora-da-ci.md).
- O [ADR 0086](../adr/0086-renovacao-unica-e-fim-de-sessao-no-frontend.md) complementa o [ADR 0078](../adr/0078-sessao-no-navegador.md): a renovação passa a valer para qualquer 401 autenticado, não só `TOKEN_EXPIRADO`. O ADR 0078 não foi alterado.
- O Task 14 do plano antigo falava de publicação de imagem e CI/CD. Isso está no Task 16.

## Pendências

- Captura de leads: item 15a.
- Telas de usuários, perfis e demais telas do painel: Task 15. O convite ainda é criado por API.
- Cookie HttpOnly no lugar do `sessionStorage` (evolução do ADR 0078).
- Nome da empresa na barra sem permissões extras: o contrato de `/auth/me` só traz identificadores. Possível evolução do backend.
- Subir backend, banco e Mailpit na CI do frontend e comparar o cliente gerado com o backend real: Task 16.
- O README do `boleto-frontend` tem dois títulos colados ao fim do parágrafo anterior (`### Regerar o cliente da API` e `## Verificação local`). Corrigir num PR pequeno do `boleto-frontend`, que esta tarefa de documentação não altera.

## Histórico

| Data | Atualização |
|---|---|
| 2026-12-16 | Entrega B (PR #28) integrada, com ADR 0083 |
| 2026-12-16 | Entrega A (`boleto-frontend` PR #3) integrada, com demonstração real |
| 2026-12-16 | Registro, ADRs 0084 a 0088, guias e capturas |