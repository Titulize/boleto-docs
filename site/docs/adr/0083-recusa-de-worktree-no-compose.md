---
title: 'ADR 0083: Recusa de caminho de build em .worktrees no Compose'
---
# ADR 0083: Recusa de caminho de build em `.worktrees` no Compose
- **Status:** Aceito
- **Data:** 2026-12-16
## Contexto
O `docker-compose.yml` lê `BACKEND_CONTEXT`, `MIGRATIONS_CONTEXT` e `FRONTEND_CONTEXT` do ambiente ([ADR 0035](./0035-compose-sobe-a-aplicacao-inteira.md) e [ADR 0082](./0082-servico-frontend-no-compose.md)). Uma variável definida num terminal de agente apontou para um worktree já apagado. No terminal do usuário, `docker compose up -d --build` falhou com `unable to prepare context: path "...\boleto-frontend\.worktrees\task-13-cobertura" not found`. Num terminal limpo a subida funcionou.
O pior caso é o worktree ainda existir: o build sai sem erro, com o código de outra branch, e ninguém percebe. Os agentes usam worktrees nas demonstrações, então a recusa precisa de uma liberação explícita.
## O que o Compose consegue fazer
Testado no Docker Compose v5.5.1:
- A interpolação só tem `:-`, `-`, `:?`, `?`, `:+` e `+`. `${VAR/padrão/troca}` dá `invalid interpolation format`. Logo o YAML não consegue testar o conteúdo do caminho.
- O `up --build` constrói todas as imagens antes de iniciar qualquer container. Um serviço de verificação não roda antes dos builds.
- Um caminho de build que não existe falha na preparação do contexto, antes de qualquer serviço. Nada no Compose intercepta esse erro.
## Decisão
Duas camadas, ambas só com comandos padrão do Compose e do bootstrap:
1. **Serviço `guarda-worktree` no Compose** (sem profile). Reusa a imagem do `postgres` (já baixada) só pelo `sh`, roda `docker/guarda-worktree.sh` montado somente leitura, sem rede, e sai com 0 ou 1. O `flyway`, o `backend` e o `frontend` têm `depends_on: guarda-worktree: condition: service_completed_successfully`. Recebe os três `*_CONTEXT` como o Compose os resolveu (terminal, `.env` ou padrão) e `BOLETO_PERMITIR_WORKTREE`.
   - Se algum `*_CONTEXT` contém `.worktrees`, imprime `ERRO: caminho de build dentro de .worktrees.`, o nome e o valor, a causa provável e como limpar a variável, e sai com 1. O `up` falha com `service "guarda-worktree" didn't complete successfully: exit 1` e nenhum dos três serviços inicia. A mensagem fica em `docker compose logs guarda-worktree`.
   - `BOLETO_PERMITIR_WORKTREE=1` libera, com um aviso. Só o valor `1` libera. O padrão no Compose e no `.env.example` é `0`.
   - A checagem é por texto (`*.worktrees*`), funciona com `/` e `\`.
2. **`bootstrap compose-env`, mostrado também pelo `doctor`** (`.sh` e `.ps1`). Lista as variáveis do Compose definidas no terminal: `COMPOSE_*`, `BACKEND_CONTEXT`, `MIGRATIONS_CONTEXT`, `FRONTEND_CONTEXT`, `POSTGRES_PORT`, `VALKEY_PORT`, `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`, `BACKEND_PORT`, `FRONTEND_PORT`, `DOCS_PORT`, `GRAFANA_PORT` e `BOLETO_PERMITIR_WORKTREE`. Variáveis vazias são ignoradas. Dá `[WARN]` (nunca falha) para `*_CONTEXT` dentro de `.worktrees`, para `*_CONTEXT` que aponta para uma pasta que não existe (o erro `unable to prepare context`) e para `BOLETO_PERMITIR_WORKTREE=1`. As demais aparecem como informação.
### Avaliação do `doctor`
Vale mostrar as variáveis. Uma variável do terminal vale mais que o `.env`, e foi isso que quebrou o `up` sem deixar rastro no repositório. É a única camada que pega o caso do worktree **apagado**, porque o guarda não chega a rodar: o Compose falha antes, na preparação do contexto. O risco de vazar segredo é nulo, porque a lista é fechada (nomes de contexto, `COMPOSE_*` e portas) e `POSTGRES_PASSWORD` e semelhantes nunca são lidas.
### Limite assumido
O Compose não permite recusar o caminho **antes** do build. Para o worktree apagado, o erro do Docker continua o mesmo; o `compose-env` (e o guia) dão o diagnóstico. Para o worktree existente, o guarda impede que a aplicação suba com o código errado, mas a imagem pode ter sido construída. O `up -d` sem `--build` com imagem já existente não reconstrói, e o guarda ainda assim roda.
## Consequências
- O `up` padrão ganha um serviço de vida curta (`guarda-worktree`, estado `exited (0)` no `docker compose ps -a`). O `ps` sem `-a` não o mostra.
- Demonstrações dos agentes com worktree precisam de `BOLETO_PERMITIR_WORKTREE=1`, definida só no processo do script (`pwsh -NoProfile -File`) e nunca no `.env` nem num terminal que o usuário use.
- A CI do `boleto-docs` continua nomeando só `postgres valkey mailpit` no `up`. Ela roda `docker compose run --rm --no-deps guarda-worktree` em três cenários (padrão, recusa e liberação) e `config --services` passa a listar `guarda-worktree`.
- `npm test` roda o script de verdade com `sh` (Linux, macOS e Git Bash). Sem `sh` no `PATH` os três testes de comportamento são pulados; os de estrutura rodam sempre. Os cenários do `compose-env` estão em `bootstrap/tests/compose-env.tests.sh` e `.ps1`, rodados na CI.
- O guarda lê o texto `.worktrees`. Um worktree em outra pasta passa. A convenção do projeto é `<repo>/.worktrees/<nome>` ([padrão do projeto](../guias/padrao-do-projeto.md)).
## Alternativas consideradas
| Alternativa | Por que não |
|---|---|
| Validar o caminho no próprio `docker-compose.yml` | A interpolação não compara texto. `${VAR:?}` só testa vazio |
| Serviço de verificação que bloqueia o build | O Compose constrói tudo antes de iniciar containers. Não há como ordenar |
| Script ou wrapper em volta do `docker compose` | Contraria o [ADR 0022](./0022-compose-unico.md) e o [ADR 0035](./0035-compose-sobe-a-aplicacao-inteira.md): só comandos padrão |
| Só o aviso no `doctor` | Ninguém roda o `doctor` antes de cada `up`. O guarda age no `up` |
| Guarda também como etapa de build (`RUN` num Dockerfile) | Só roda quando a imagem é construída. Um `up` sem `--build` com imagem pronta passaria |
| Fazer o `postgres`, `valkey` e `mailpit` esperarem o guarda | Mudaria o `up -d --wait postgres valkey mailpit` da CI e do guia (a infraestrutura não usa `*_CONTEXT`) |