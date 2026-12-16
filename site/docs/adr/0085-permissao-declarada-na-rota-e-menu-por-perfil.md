---
title: 'ADR 0085: Permissão declarada na rota e menu por perfil'
---

# ADR 0085: Permissão declarada na rota e menu por perfil

- **Status:** Aceito
- **Data:** 2026-12-16

## Contexto

O [ADR 0078](./0078-sessao-no-navegador.md) diz que o frontend só reflete `/auth/me` e `/menu`. O Task 13 tinha um guard que só checava a sessão. O Task 14 precisava impedir que o usuário abra uma tela para a qual o perfil não tem permissão, sem que o frontend passe a decidir autorização.

## Decisão

- **`exigePermissao('TELA', 'ACAO')`** (`core/sessao/permissao.guard.ts`) declara a permissão de uma rota do painel. A ação padrão é `VISUALIZAR`. A função devolve `canActivate` e `data.permissao`, e se espalha na rota: `{ path: 'usuarios', ...exigePermissao('USUARIOS'), loadComponent: ... }`.
- **Códigos `TELA:ACAO`**, os mesmos de `/menu` e `/auth/me` (`USUARIOS`, `PERFIS`, `VISUALIZAR`, `INCLUIR`, `ALTERAR`, `EXCLUIR`).
- **Nega por padrão.** Rota que usa o guard e não declara permissão nega o acesso: esquecer a declaração nunca abre a tela. A exceção é `/painel/tela/:codigo`, cuja tela vem do código da URL (`empresas-clientes` vira `EMPRESAS_CLIENTES`, ação `VISUALIZAR`).
- **Sem sessão**, o guard leva a `/entrar` com `retorno`. **Sem a permissão**, leva a `/sem-acesso`, a mesma tela do 403 global do interceptor de erros.
- **Menu e botões.** O menu lateral continua vindo só de `/menu`. Para mostrar ou esconder um botão por ação, use `SessaoStore.temPermissao(tela, acao)`. Isso melhora a experiência e nada mais: o backend aplica `@RequerPermissao` em cada chamada e responde 403 ([ADR 0048](./0048-permissoes-por-anotacao-e-assumir-empresa.md)).
- **Barra superior.** Mostra o usuário, a empresa efetiva (`tenantId`) e, quando `tenantOrigemId` difere, um aviso visível com a empresa de origem. `/auth/me` traz só os identificadores. O nome vem de `GET /empresa-gestora` (exige `EMPRESA_GESTORA:VISUALIZAR`) e, para a origem, de `GET /plataforma/empresas/{id}` (exige `PLATAFORMA_EMPRESAS:VISUALIZAR`). Sem essas permissões a barra mostra `Empresa <início do identificador>`.

## Consequências

- O frontend não tem tabela própria de permissões nem decide tenant. Quem adultera o guard no navegador só vê uma tela vazia, porque o backend recusa as chamadas.
- Toda tela nova do painel precisa de `...exigePermissao(...)` na rota, de um teste do caso sem permissão indo a `/sem-acesso` e do código da tela em `core/menu/menu-rotas.ts`. O roteiro está no README do `boleto-frontend` e em [Frontend](../arquitetura/frontend.md#guards-e-como-declarar-a-permissão-de-uma-rota-nova).
- O nome da empresa na barra depende de permissões que nem todo perfil tem. O texto de contingência é intencional.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Guard que deduz a permissão pelo caminho da rota | Acopla o nome da URL ao código da tela e falha em silêncio quando divergem |
| Liberar quando a rota não declara permissão | Esquecer a declaração abriria a tela |
| Esconder só o item de menu | A URL digitada continuaria abrindo a tela |
| Backend devolver o nome das empresas em `/auth/me` | Mudaria o contrato do Task 9. Fica como possível evolução |