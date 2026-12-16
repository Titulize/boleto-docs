---
title: 'Task 13: Esqueleto do frontend'
---

# Task 13: Esqueleto do frontend

- **Situação:** Em andamento (falta fechar o PR de documentação e a CI dele)
- **Início:** 2026-12-16
- **Última atualização:** 2026-12-16
- **Repositórios:** `boleto-docs`, `boleto-frontend`

## Objetivo

Entregar a base do painel em Angular: layout, navegação, sessão, tema configurável, cliente da API, testes, imagem com nginx e o serviço `frontend` no Compose. Demo: `localhost:4200` mostra o layout.

## Entregue

- **Entrega A (`boleto-docs`, PR #24, squash `9e6943d`, tag `v0.8.0`):** `[frontend.packages]` atualizado, `[tools.nginx]`, ADRs 0072 a 0081. O `boleto-frontend` nasceu com o commit `chore: inicia repositório` direto na `main` ([ADR 0072](../adr/0072-primeira-main-boleto-frontend.md)).
- **Entrega B (`boleto-frontend`, PR #1, squash `1087815`):** esqueleto Angular 22 zoneless, tema e marca, landing pré-renderizada com SEO, `/entrar`, painel com menu de `/menu`, rota lazy de exemplo, 403 e 404, cliente gerado, 57 testes Vitest, 27 testes Playwright (2 `@real`), Lighthouse, Dockerfile em três estágios, nginx sem root e CI.
- **Entrega C (`boleto-docs`, esta):** serviço `frontend` no `docker-compose.yml` (`boleto-frontend:dev`, `127.0.0.1:4200`, no `up` padrão, depois do backend saudável), `FRONTEND_PORT` e `FRONTEND_CONTEXT` no `.env.example`, teste em `scripts/compose.test.mjs`, [ADR 0082](../adr/0082-servico-frontend-no-compose.md), página [Frontend](../arquitetura/frontend.md), `containers.md`, guias de Compose, ambiente e versões, README e `tasks.md`.

## Verificação

| O quê | Como | Resultado |
|---|---|---|
| Demo em projeto separado | `docker compose -p boleto-t13c -f docker-compose.yml -f demo-override.yml up -d --build --wait` (portas e imagens próprias) | 6 serviços no ar, `flyway` com saída 0, `backend` e `frontend` saudáveis |
| Layout no navegador | Playwright com backend real, captura `.agents/tasks/task-13/painel-real.png` | barra superior, menu de `/menu` e boas-vindas |
| E2E contra o contêiner | `npx playwright test` com `E2E_BASE_URL=http://127.0.0.1:14213` e `E2E_REAL=1` | 27 passaram; os 2 `@real` repetidos sozinhos: 2 passaram |
| Imagem | `id`, `nginx -v`, cabeçalhos | usuário `10001`, nginx 1.30.6, CSP e `Cache-Control` corretos |
| Ambiente do usuário | `docker ps -a`, `docker images` depois do `down -v` | `boleto-dev-*` e `boleto-backend:dev` intactos |
| `npm test` do `boleto-docs` | local | 74 passaram, 0 falharam |
| `npx commitlint --from origin/main --to HEAD`, `npm run validate`, `npm run sync:check` | local | sem erro, versões em dia |
| Build do site | `docker compose -p boleto-t13c-docs --profile docs run --rm --no-deps docs sh -c "npm ci && npm run build"` | `[SUCCESS]`, sem link quebrado |
| `docker compose config -q` | local | sem erro |
| CI do `boleto-frontend` | PR #1 (run `49846678675`) e `main` (run `49847382937`) | verde |
| CI do `boleto-docs` na Entrega C | a registrar depois do PR | pendente |

Detalhes da demo em `.agents/tasks/task-13/demo.md`.

**Não verificado:** a porta padrão 4200 no ambiente `boleto-dev` do usuário (a demo usou 14213); captura de tela da landing e de `/entrar` (só o painel foi capturado); navegadores além do Chromium; comparação do cliente gerado com o backend real na CI.

## Falhas e correções

- PR #25, job "Compose de desenvolvimento (Linux)" do workflow CI (run `49851672990`): falhou porque o `ci.yml` ainda esperava a lista de serviços sem `frontend`. Corrigido na mesma branch, com a lista `backend flyway frontend mailpit postgres valkey`.
- O E2E rodou os testes `@real` na primeira passada porque `E2E_REAL=1` estava definido na sessão do terminal. Sem a variável, o `grepInvert` os pula. O resultado dos dois cenários foi repetido isoladamente.
- O plano citava o código `TOKEN_EXPIRADO`. O backend emite `TOKEN_INVALIDO`, e o frontend usa esse.
- Detalhe visual: na captura, os ícones do menu ficam um pouco acima da linha do texto.

## Decisões e desvios do plano

ADRs 0072 a 0082. `zone.js` e `openapi-generator-cli` saíram do `versions.toml`, e TypeScript ficou em 6.0.3 ([Versões](../guias/versoes.md#pacotes-do-frontend)).

## Pendências

- Cobertura Vitest com limite de 80% em `core` e `layout`: não está ativa, porque `@vitest/coverage-v8` não está no `versions.toml`. Entra com uma tag nova do `boleto-docs`.
- Página `/definir-senha` (link do e-mail de convite) cai em 404 até o Task 14.
- Captura de leads na página pública: item 15a, mapeado.
- Refresh token em cookie HttpOnly: evolução mapeada ([ADR 0078](../adr/0078-sessao-no-navegador.md)), exige backend, CSRF e CORS.
- Produção: configurar `boleto.seguranca.proxies-confiaveis` por causa do proxy nginx ([ADR 0076](../adr/0076-mesma-origem-por-proxy-nginx.md)).
- Comparar o cliente gerado com o backend real na CI: Task 16.
- Fechar esta página com a CI do PR da Entrega C e marcar o Task 13 como concluído.

## Histórico

| Data | Atualização |
|---|---|
| 2026-12-16 | Entregas A e B integradas; Entrega C com Compose, demo e documentação |
