---
sidebar_position: 9
title: Frontend
---

# Frontend

O `boleto-frontend` é a SPA Angular do painel administrativo, a base reutilizável do produto ([ADR 0071](../adr/0071-a-base-e-o-produto.md)). O Task 13 entregou o esqueleto: layout, navegação, sessão, tema, cliente da API, testes, imagem e serviço no Compose. O Task 14 entregou as telas de acesso, os guards por permissão e a renovação da sessão. As telas do painel vêm no Task 15.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `src/app/core` | configuração em runtime, sessão (signals) e guards, interceptores, tratamento de erros, mapa tela para rota (`menu`), política de senha e leitura do token do link (`senha`) |
| `src/app/shared` | componentes sem regra de negócio |
| `src/app/layout` | barra superior (usuário, empresa, sair) e menu lateral (vindo de `/menu`) |
| `src/app/features` | uma pasta por tela, com rotas lazy |
| `src/app/api` | cliente gerado do OpenAPI (não editar à mão) |
| `src/marca` | tema (`marca.scss`) e textos e logo (`marca.ts`): trocar de marca é editar essa pasta |
| `openapi/openapi.json` | contrato do backend, versionado |

Standalone, zoneless e com signals ([ADR 0073](../adr/0073-estrutura-do-frontend.md)). Tema em Material 3, com modo claro, escuro e automático ([ADR 0074](../adr/0074-tema-e-marca.md)).

## Rotas

| Rota | Guard | O que é |
|---|---|---|
| `/` | nenhum | página pública pré-renderizada, com SEO ([ADR 0081](../adr/0081-pagina-publica-e-seo.md)) |
| `/entrar` | nenhum | login com erros por código, `?retorno=` e `?motivo=`; sem indexação |
| `/esqueci-senha` | nenhum | pede o link de recuperação, sempre com a mesma resposta |
| `/definir-senha` | nenhum | link do convite, com o token em `#token=` |
| `/redefinir-senha` | nenhum | link da recuperação, mesma tela com outros textos |
| `/painel/inicio` | `sessaoGuard` no pai | boas-vindas. O `/painel` inteiro exige sessão |
| `/painel/exemplo` | `PAINEL:VISUALIZAR` | rota lazy de exemplo |
| `/painel/tela/:codigo` | `<CODIGO>:VISUALIZAR` | aviso "ainda não foi construída" para telas do menu sem componente |
| `/sem-acesso` e `**` | nenhum | 403 e 404 |

As telas de acesso não são indexadas (`robots.txt`) e o nginx envia `Referrer-Policy: no-referrer` nelas ([ADR 0084](../adr/0084-token-de-link-no-fragmento-e-sem-login-automatico.md), [ADR 0087](../adr/0087-retorno-seguro-e-erros-por-codigo-nas-telas-de-acesso.md)).

O frontend só reflete `/auth/me` e `/menu`. Ele não decide tenant nem permissão: os guards melhoram a experiência e o backend recusa o que não é permitido com 403 ([ADR 0085](../adr/0085-permissao-declarada-na-rota-e-menu-por-perfil.md)).

### Guards e como declarar a permissão de uma rota nova

- `sessaoGuard` (`core/sessao/sessao.guard.ts`) protege `/painel`. Sem sessão, leva a `/entrar?retorno=<rota>`.
- `exigePermissao('TELA', 'ACAO')` (`core/sessao/permissao.guard.ts`) declara a permissão de uma rota filha. A ação padrão é `VISUALIZAR`. Os códigos são os de `/menu` e `/auth/me`.
- Uma rota que usa o guard sem declarar a permissão nega o acesso. Esquecer a declaração nunca abre a tela.

Para uma tela nova em `src/app/features/painel/painel.routes.ts`:

```ts
{
  path: 'usuarios',
  ...exigePermissao('USUARIOS'),            // ou exigePermissao('USUARIOS', 'ALTERAR')
  title: 'Usuários',
  loadComponent: () => import('./usuarios/usuarios').then((m) => m.Usuarios),
},
```

Depois ligue o código da tela ao ícone e à rota em `core/menu/menu-rotas.ts`, escreva o teste de componente e um E2E com o caso sem permissão indo a `/sem-acesso`. Para um botão que depende de ação (`INCLUIR`, `ALTERAR`, `EXCLUIR`), use `SessaoStore.temPermissao('USUARIOS', 'INCLUIR')`. O roteiro completo está no README do `boleto-frontend`.

### Barra superior e menu por perfil

O menu lateral vem só de `/menu`: cada perfil vê as telas que pode abrir. A barra superior mostra o usuário, a empresa efetiva (`tenantId`) e, quando a plataforma atua em outra empresa (`tenantOrigemId` diferente), um aviso visível com a empresa de origem. O nome da empresa vem de `GET /empresa-gestora` (exige `EMPRESA_GESTORA:VISUALIZAR`) e o da origem de `GET /plataforma/empresas/{id}` (exige `PLATAFORMA_EMPRESAS:VISUALIZAR`). Sem essas permissões a barra mostra `Empresa <início do identificador>`.

## Sessão

O access token fica só em memória. O refresh token fica no `sessionStorage` ([ADR 0078](../adr/0078-sessao-no-navegador.md)). Ao carregar a página, o frontend chama `POST /auth/refresh`, depois `/auth/me` e `/menu`. O access vale 1 hora e a sessão termina à meia-noite de São Paulo ([ADR 0045](../adr/0045-claims-tempos-e-sessao-diaria.md)). O comportamento está no [ADR 0086](../adr/0086-renovacao-unica-e-fim-de-sessao-no-frontend.md):

| Situação | O que acontece |
|---|---|
| Qualquer 401 numa chamada autenticada | O `authInterceptor` dispara uma única renovação, compartilhada por todas as chamadas em paralelo, e repete cada chamada uma vez. Se outra chamada já trocou o token, só repete |
| Renovação falha (por exemplo, depois da meia-noite) | A sessão é limpa e a pessoa vai a `/entrar?motivo=sessao-expirada&retorno=<rota>`, com a explicação de que a sessão termina à meia-noite |
| Backend responde `REFRESH_REUTILIZADO` | A sessão é limpa e a pessoa vai a `/entrar?motivo=sessao-revogada&retorno=<rota>`, com a mensagem de segurança (o backend já revogou a sessão) |
| Sair | `POST /auth/logout`, limpeza da sessão e `/entrar`. Se a API não responder, sai localmente |

As rotas `/auth/login`, `/auth/refresh`, `/auth/esqueci-senha` e `/auth/definir-senha` ficam fora do interceptor, para não haver laço. Depois do login ou da renovação, `?retorno=` só aceita caminhos de `/painel`.
## Cliente da API

`npm run api:atualizar` baixa `/v3/api-docs` do backend em `openapi/openapi.json`, `npm run api:gerar` gera `src/app/api` com o `ng-openapi-gen`, e `npm run api:verificar` (na CI) falha se o gerado divergir do contrato versionado ([ADR 0075](../adr/0075-cliente-da-api.md)). A comparação com o backend real é local por enquanto.

## Origem, configuração e imagem

- **Mesma origem.** O nginx repassa `/api/` ao backend, sem CORS ([ADR 0076](../adr/0076-mesma-origem-por-proxy-nginx.md)). No `ng serve`, o `proxy.conf.json` faz o mesmo.
- **Configuração em runtime.** `/config.json` (`apiBaseUrl` e `ambiente`) é gerado ao iniciar o contêiner a partir de variáveis `FRONTEND_*` ([ADR 0077](../adr/0077-configuracao-em-runtime.md)).
- **Imagem.** Amazon Linux 2023 com nginx pinado, usuário `10001`, porta 8080, CSP restrita ([ADR 0079](../adr/0079-imagem-e-nginx-do-frontend.md)).
- **Compose.** O serviço `frontend` sobe no `docker compose up -d` em `http://localhost:4200` ([ADR 0082](../adr/0082-servico-frontend-no-compose.md) e [Compose de desenvolvimento](../guias/compose-dev.md#frontend)).

## Testes e qualidade

Vitest (unitários, 129 testes e 95,59% das linhas em `core` e `layout` no fim do Task 14, mínimo de 80% na CI), Playwright em Chromium contra a imagem (landing, telas de acesso, menu, guards, sessão, erros, tema, axe e CSP; 58 testes), Lighthouse na landing, ESLint e Prettier ([ADR 0080](../adr/0080-testes-qualidade-e-ci-do-frontend.md)). Comandos e o roteiro para acrescentar uma tela nova estão no README do `boleto-frontend`.

Os testes `@real` (`e2e/real.spec.ts` e `e2e/acesso-real.spec.ts`) usam o backend real e o Mailpit e rodam só com `E2E_REAL=1`. Ficam fora da CI ([ADR 0088](../adr/0088-demo-real-fora-da-ci.md)). A demonstração do Task 14 está no [registro](../progresso/task-14-telas-de-acesso.md).

## Limites conhecidos

- A CSP usa `style-src 'unsafe-inline'`, que o Angular Material exige.
- A política de senha do cliente repete a do backend, sem a lista de senhas comuns nem a regra de e-mail e nome. Mudou a regra no backend, mude `core/senha/politica-senha.ts`.
- O `Retry-After` só é lido com a API na mesma origem.
- O refresh no `sessionStorage` é mitigado pela CSP, não eliminado. A evolução é o cookie HttpOnly ([ADR 0078](../adr/0078-sessao-no-navegador.md)).