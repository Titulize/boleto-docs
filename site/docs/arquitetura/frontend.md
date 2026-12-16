---
sidebar_position: 9
title: Frontend
---

# Frontend

O `boleto-frontend` é a SPA Angular do painel administrativo, a base reutilizável do produto ([ADR 0071](../adr/0071-a-base-e-o-produto.md)). O Task 13 entregou o esqueleto: layout, navegação, sessão, tema, cliente da API, testes, imagem e serviço no Compose. As telas de acesso e do painel vêm nos Tasks 14 e 15.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `src/app/core` | configuração em runtime, sessão (signals), interceptores, tratamento de erros |
| `src/app/shared` | componentes sem regra de negócio |
| `src/app/layout` | barra superior e menu lateral (vindo de `/menu`) |
| `src/app/features` | uma pasta por tela, com rotas lazy |
| `src/app/api` | cliente gerado do OpenAPI (não editar à mão) |
| `src/marca` | tema (`marca.scss`) e textos e logo (`marca.ts`): trocar de marca é editar essa pasta |
| `openapi/openapi.json` | contrato do backend, versionado |

Standalone, zoneless e com signals ([ADR 0073](../adr/0073-estrutura-do-frontend.md)). Tema em Material 3, com modo claro, escuro e automático ([ADR 0074](../adr/0074-tema-e-marca.md)).

## Rotas

| Rota | O que é |
|---|---|
| `/` | página pública pré-renderizada, com SEO ([ADR 0081](../adr/0081-pagina-publica-e-seo.md)) |
| `/entrar` | login mínimo (formulário reativo, erros em português); sem indexação |
| `/painel/inicio` | boas-vindas, exige sessão |
| `/painel/exemplo` | rota lazy de exemplo para os Tasks 14 e 15 |
| `/sem-acesso` e `**` | 403 e 404 |

O frontend só reflete `/auth/me` e `/menu`. Ele não decide tenant nem permissão: o guard só checa se há sessão, e o backend recusa o que não é permitido.

## Sessão

O access token fica só em memória. O refresh token fica no `sessionStorage` ([ADR 0078](../adr/0078-sessao-no-navegador.md)). Ao carregar a página, o frontend chama `POST /auth/refresh`, depois `/auth/me` e `/menu`. Uma resposta 401 do backend dispara uma única renovação, compartilhada por todas as chamadas em curso, e a chamada original é repetida. Falha na renovação limpa a sessão e leva a `/entrar`. O código de erro de token vencido que o backend emite é `TOKEN_INVALIDO`.

## Cliente da API

`npm run api:atualizar` baixa `/v3/api-docs` do backend em `openapi/openapi.json`, `npm run api:gerar` gera `src/app/api` com o `ng-openapi-gen`, e `npm run api:verificar` (na CI) falha se o gerado divergir do contrato versionado ([ADR 0075](../adr/0075-cliente-da-api.md)). A comparação com o backend real é local por enquanto.

## Origem, configuração e imagem

- **Mesma origem.** O nginx repassa `/api/` ao backend, sem CORS ([ADR 0076](../adr/0076-mesma-origem-por-proxy-nginx.md)). No `ng serve`, o `proxy.conf.json` faz o mesmo.
- **Configuração em runtime.** `/config.json` (`apiBaseUrl` e `ambiente`) é gerado ao iniciar o contêiner a partir de variáveis `FRONTEND_*` ([ADR 0077](../adr/0077-configuracao-em-runtime.md)).
- **Imagem.** Amazon Linux 2023 com nginx pinado, usuário `10001`, porta 8080, CSP restrita ([ADR 0079](../adr/0079-imagem-e-nginx-do-frontend.md)).
- **Compose.** O serviço `frontend` sobe no `docker compose up -d` em `http://localhost:4200` ([ADR 0082](../adr/0082-servico-frontend-no-compose.md) e [Compose de desenvolvimento](../guias/compose-dev.md#frontend)).

## Testes e qualidade

Vitest (unitários), Playwright em Chromium contra a imagem (landing, login, menu, erros, tema, axe e CSP), Lighthouse na landing, ESLint e Prettier ([ADR 0080](../adr/0080-testes-qualidade-e-ci-do-frontend.md)). Comandos e o roteiro para acrescentar uma tela nova estão no README do `boleto-frontend`.