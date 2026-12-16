---
title: 'Task 13: Esqueleto do frontend'
---

# Task 13: Esqueleto do frontend

- **Situação:** Concluída
- **Início:** 2026-12-16
- **Última atualização:** 2026-12-16
- **Repositórios:** `boleto-docs`, `boleto-frontend`

## Objetivo

Entregar a base do painel em Angular: layout, navegação, sessão, tema configurável, cliente da API, testes, imagem com nginx e o serviço `frontend` no Compose. Demo: `localhost:4200` mostra o layout.

## Entregue

- **Entrega A (`boleto-docs`, PR #24, squash `9e6943d`, tag `v0.8.0`):** `[frontend.packages]` atualizado, `[tools.nginx]`, ADRs 0072 a 0081. O `boleto-frontend` nasceu com o commit `chore: inicia repositório` direto na `main` ([ADR 0072](../adr/0072-primeira-main-boleto-frontend.md)).
- **Entrega B (`boleto-frontend`, PR #1, squash `1087815`):** esqueleto Angular 22 zoneless, tema e marca, landing pré-renderizada com SEO, `/entrar`, painel com menu de `/menu`, rota lazy de exemplo, 403 e 404, cliente gerado, 57 testes Vitest, 27 testes Playwright (2 `@real`), Lighthouse, Dockerfile em três estágios, nginx sem root e CI.
- **Entrega C (`boleto-docs`, PR #25, squash `2da90ea`):** serviço `frontend` no `docker-compose.yml` (`boleto-frontend:dev`, `127.0.0.1:4200`, no `up` padrão, depois do backend saudável), `FRONTEND_PORT` e `FRONTEND_CONTEXT` no `.env.example`, teste em `scripts/compose.test.mjs`, [ADR 0082](../adr/0082-servico-frontend-no-compose.md), página [Frontend](../arquitetura/frontend.md), `containers.md`, guias de Compose, ambiente e versões, README e `tasks.md`.
- **Entrega D, fechamento (2026-12-16):** oleto-docs PR #26 (squash 3001869, tag 0.9.0, @vitest/coverage-v8 5.1.2 no ersions.toml) e oleto-frontend PR #2 (squash 26aade): cobertura Vitest com mínimo de 80% de linhas em core e layout (
pm run test:cobertura, na CI; real 93,18%), menu e botões com o ícone alinhado ao texto, quatro destaques da landing que saíam sem ícone, teste E2E de alinhamento e teste unitário dos nomes de ícone.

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
| CI do `boleto-docs` na Entrega C | PR #25 (runs `49852226763` CI e `49852226730` Documentação) e `main` (`49853383613`, `49853383432`) | verde |
| CI da Entrega D | `boleto-docs` PR #26 (`49855769378`, `49855769367`) e `main` (`49857377586`, `49857377394`); `boleto-frontend` PR #2 (`49859123808`) e `main` (`49860113792`) | verde |
| Cobertura | `npm run test:cobertura` no `boleto-frontend`; teste de que o limite vale (limite em 99 falhou com `Coverage for lines (93.18%) does not meet global threshold (99%)`, valor 80 restaurado) | 58 testes, 93,18% de linhas em `core` e `layout` |
| Demo da Entrega D | projeto `boleto-t13e` (portas 25523, 26423, 21023, 28023, 18123 e 14223; imagens `boleto-t13e-*:demo`), `up -d --build --wait`, E2E em `http://127.0.0.1:14223` | 26 E2E simulados e 2 `@real` passaram |
| Lighthouse da landing (`/`) | `npm run lighthouse` (perfil desktop, 3 execuções) e Lighthouse padrão (celular, throttling simulado) | desktop: desempenho 100, acessibilidade 100, boas práticas 100, SEO 100. Celular: 97, 100, 100, 100 (LCP 2,4 s, CLS 0,071). Nenhuma nota abaixo de 90 |
| Lighthouse de `/entrar` (celular) | Lighthouse padrão | 97, 100, 100 e SEO 58, por escolha: a página tem `noindex, nofollow` para não aparecer em buscadores |
| Capturas de tela | Playwright (Chromium) no `boleto-t13e`, em `.agents/tasks/task-13/` | `landing-topo.png`, `landing-completa.png`, `landing-celular.png`, `entrar.png` e `painel-menu-corrigido.png` |

Detalhes da primeira demo em `.agents/tasks/task-13/demo.md`. Relatórios do Lighthouse em `lighthouse-landing-desktop.html` e `lighthouse-landing-mobile.html`, na mesma pasta.

**Não verificado:** a porta padrão 4200 no ambiente `boleto-dev` do usuário (as demos usaram 14213 e 14223); navegadores além do Chromium; comparação do cliente gerado com o backend real na CI (Task 16). Os números do Lighthouse vêm de `127.0.0.1`, sem latência de rede real: em produção, medir de novo.

## Falhas e correções

- PR #25, job "Compose de desenvolvimento (Linux)" do workflow CI (run `49851672990`): falhou porque o `ci.yml` ainda esperava a lista de serviços sem `frontend`. Corrigido na mesma branch, com a lista `backend flyway frontend mailpit postgres valkey`.
- O E2E rodou os testes `@real` na primeira passada porque `E2E_REAL=1` estava definido na sessão do terminal. Sem a variável, o `grepInvert` os pula. O resultado dos dois cenários foi repetido isoladamente.
- O plano citava o código `TOKEN_EXPIRADO`. O backend emite `TOKEN_INVALIDO`, e o frontend usa esse.
- Detalhe visual (corrigido no PR #2): os ícones do menu ficavam 6,5 px acima do centro do texto. O teste E2E novo falhou sem a correção e passou com ela. O mesmo defeito aparecia nos botões "Fale com a gente" e "Sair" (ícone `inline-flex` na linha de base) e foi corrigido com `vertical-align: middle` no `Icone`.
- Achado na captura da landing (corrigido no PR #2): quatro destaques usavam nomes de ícone que não existem em `ICONES` (`admin_panel_settings`, `apartment`, `monitoring`, `deployed_code`) e saíam sem ícone. Passaram a usar `shield`, `business`, `chart` e `extension`, com teste unitário que impede a volta.
- Na CI do PR #25, o job "Compose de desenvolvimento (Linux)" falhou (run `49851672990`, depois cancelada pela execução da correção). A causa e a correção estão no primeiro item acima.
- Na limpeza, `git worktree remove` falhou com "Filename too long" por causa do `node_modules` do worktree `task-13-cobertura`. A pasta foi removida com `rmdir /s /q`. O worktree `task-13-esqueleto`, preso desde a Entrega B, foi removido do mesmo jeito.

## Decisões e desvios do plano

ADRs 0072 a 0082. `zone.js` e `openapi-generator-cli` saíram do `versions.toml`, e TypeScript ficou em 6.0.3 ([Versões](../guias/versoes.md#pacotes-do-frontend)).

## Pendências (de outras tarefas; não impedem a conclusão do Task 13)


- Página `/definir-senha` (link do e-mail de convite) cai em 404 até o Task 14 (telas de acesso).
- Captura de leads na página pública: item 15a, mapeado.
- Refresh token em cookie HttpOnly: evolução mapeada ([ADR 0078](../adr/0078-sessao-no-navegador.md)), exige backend, CSRF e CORS.
- Produção: configurar `boleto.seguranca.proxies-confiaveis` por causa do proxy nginx ([ADR 0076](../adr/0076-mesma-origem-por-proxy-nginx.md)).
- Comparar o cliente gerado com o backend real na CI: Task 16.


## Histórico

| Data | Atualização |
|---|---|
| 2026-12-16 | Entregas A e B integradas; Entrega C com Compose, demo e documentação |
| 2026-12-16 | Entrega D: cobertura de 80%, ícones corrigidos, capturas e Lighthouse. Task 13 concluída |
